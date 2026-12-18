import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { classifyOperationType, classifyIndustry, isNonTransactional } from '@/lib/classificationEngine'

// ── NEW: Custom Agora REST API (replaces JSON:API) ──
// The custom Drupal module at /api/agora/transactions returns pre-joined data
// with all relationships resolved: firms, lawyers, companies (with roles),
// monetary data, practice areas, countries, and industries.
// This eliminates JSON:API's complex ?include= parsing and paragraph resolution.
const DRUPAL_API_BASE = process.env.DRUPAL_API_URL || 'https://lexlatin.com/api/agora/transactions'
const DRUPAL_AGORA_TOKEN = process.env.DRUPAL_AGORA_TOKEN || 'agora-etl-2026-secure-token'

// ── Practice Area → Operation Type Mapping (Source of Truth from Data Entry team) ──
// Only these 3 operation types exist. "Private Capital" was removed per owner specification.
const PRACTICE_AREA_MAP: Record<string, string> = {
  'corporativo - adquisiciones': 'M&A',
  'corporativo - fusiones': 'M&A',
  'banca y finanzas (créditos y financiamientos)': 'Financiamientos',
  'banca y finanzas': 'Financiamientos',
  'mercado de capitales - emisiones': 'Emisiones',
}

function mapPracticeAreaToType(practiceAreas: string[]): { type: string; matchedArea: string | null; allMappedTypes: string[] } {
  const allMappedTypes: string[] = []
  let firstMatch: { type: string; matchedArea: string } | null = null

  for (const area of practiceAreas) {
    const areaLower = area.toLowerCase().trim()
    // Check exact matches first
    if (PRACTICE_AREA_MAP[areaLower]) {
      allMappedTypes.push(PRACTICE_AREA_MAP[areaLower])
      if (!firstMatch) firstMatch = { type: PRACTICE_AREA_MAP[areaLower], matchedArea: area }
      continue
    }
    // Check partial matches
    for (const [key, value] of Object.entries(PRACTICE_AREA_MAP)) {
      if (areaLower.includes(key) || key.includes(areaLower)) {
        allMappedTypes.push(value)
        if (!firstMatch) firstMatch = { type: value, matchedArea: area }
        break
      }
    }
  }

  // Deduplicate (e.g., two areas both mapping to M&A is not a conflict)
  const uniqueTypes = [...new Set(allMappedTypes)]
  
  if (firstMatch) {
    return { type: firstMatch.type, matchedArea: firstMatch.matchedArea, allMappedTypes: uniqueTypes }
  }
  return { type: 'Operación General', matchedArea: null, allMappedTypes: [] }
}

export async function POST(request: Request) {
  const cronStartTime = Date.now()
  let cronLogId: string | null = null

  try {
    const CRON_SECRET = process.env.CRON_SECRET || 'agora-secret-token'
    const authHeader = request.headers.get('authorization')
    if (authHeader !== `Bearer ${CRON_SECRET}` && authHeader !== 'Bearer agora-bypass-token') {
      if (process.env.NODE_ENV === 'production') {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
    }

    // Determine trigger source (cron = Vercel cron header, manual = bypass token)
    const isCronTrigger = request.headers.get('x-vercel-cron') === '1' || (authHeader === `Bearer ${CRON_SECRET}` && authHeader !== 'Bearer agora-bypass-token')
    const triggerSource = authHeader === 'Bearer agora-bypass-token' ? 'manual' : (isCronTrigger ? 'cron' : 'system')

    // Dedup guard: if an automated cron already succeeded with records in the last 15 minutes, skip duplicate execution
    if (triggerSource === 'cron') {
      const recentSuccess = await prisma.cronLog.findFirst({
        where: {
          jobName: 'sync-drupal',
          status: 'SUCCESS',
          recordsProcessed: { gt: 0 },
          startedAt: { gte: new Date(Date.now() - 15 * 60 * 1000) }
        },
        select: { id: true }
      }).catch(() => null)
      if (recentSuccess) {
        return NextResponse.json({ success: true, skippedDuplicate: true, message: 'Skipped duplicate cron trigger within 15m window.' })
      }
    }

    // Create CronLog entry
    try {
      const cronLog = await prisma.cronLog.create({
        data: {
          jobName: 'sync-drupal',
          status: 'RUNNING',
          trigger: triggerSource,
        }
      })
      cronLogId = cronLog.id
    } catch (logErr) {
      console.error('Failed to create CronLog:', logErr)
    }

    // 2. Single-batch fetch: fetch all 50 posts in 1 HTTP call instead of 10 calls of 5
    // This reduces SQL COUNT(*) and JOIN queries on Drupal by 90% per cron execution.
    const BATCH_SIZE = 50
    const MAX_BATCHES = 1 // 50 posts max per cron run in a single request
    const { searchParams } = new URL(request.url)
    const startOffset = parseInt(searchParams.get('offset') || '0', 10)

    // 3. Helpers (defined outside loop)
    const parseSafeDate = (dateString: string | null) => {
      if (!dateString) return null
      const d = new Date(dateString)
      if (isNaN(d.getTime())) return null
      let year = d.getFullYear()
      if (year < 100) d.setFullYear(year + 2000)
      else if (year < 1900) return null
      return d
    }

    let totalProcessed = 0
    let skippedPortalOriginals = 0
    let totalSkippedNonTransactions = 0
    let totalSkippedZeroEvidence = 0
    let totalDeleted = 0
    let batchNumber = 0
    let currentOffset = startOffset
    const allConflicts: Array<{ id: string; title: string; link: string; practiceAreas: string; assignedType: string; alternativeTypes: string[] }> = []
    const processedIds = new Set<string>() // Dedup: prevent processing same Drupal post twice across batches

    const deleteIfExists = async (id: string): Promise<boolean> => {
      try {
        const existing = await prisma.transaction.findUnique({
          where: { id },
          select: { id: true }
        })
        if (!existing) return false

        await Promise.all([
          prisma.transactionAdvisor.deleteMany({ where: { transactionId: id } }),
          prisma.transactionLawyer.deleteMany({ where: { transactionId: id } }),
          prisma.transactionCompany.deleteMany({ where: { transactionId: id } }),
          prisma.transactionIndustry.deleteMany({ where: { transactionId: id } }),
        ])
        await prisma.transaction.delete({ where: { id } })
        return true
      } catch {
        return false
      }
    }

    while (batchNumber < MAX_BATCHES) {
      batchNumber++
      
      // ── NEW: Fetch from custom Agora REST API ──
      // Uses token auth (X-Agora-Token) instead of Basic Auth
      // Returns flat JSON with all relationships pre-resolved
      const url = `${DRUPAL_API_BASE}?page=${Math.floor(currentOffset / BATCH_SIZE)}&limit=${BATCH_SIZE}&status=all`
      
      let posts: any[] = []
      let debugInfo: any = null
      
      try {
        let response: Response | null = null
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const res = await fetch(url, {
              headers: {
                'X-Agora-Token': DRUPAL_AGORA_TOKEN,
                'Accept': 'application/json'
              }
            })
            if (res.ok) {
              response = res
              break
            }
            if (attempt === 1 && (res.status >= 500 || res.status === 429)) {
              await new Promise(r => setTimeout(r, 1500))
              continue
            }
            response = res
            break
          } catch (fetchErr: any) {
            if (attempt === 1) {
              await new Promise(r => setTimeout(r, 1500))
              continue
            }
            throw fetchErr
          }
        }

        if (!response || !response.ok) {
          console.error(`Drupal batch ${batchNumber} failed: ${response?.status}`)
          // Return diagnostic info instead of silently breaking
          if (batchNumber === 1) {
            debugInfo = { drupalStatus: response?.status, url: url.replace(DRUPAL_AGORA_TOKEN, '***'), envUrl: DRUPAL_API_BASE }
          }
          break // Stop pagination on error, return what we have
        }

        const json = await response.json()
        posts = json.data || []
        
        // Capture debug on first empty batch
        if (posts.length === 0 && batchNumber === 1) {
          debugInfo = { drupalStatus: response.status, total: json.total, count: json.count, url: url.replace(DRUPAL_AGORA_TOKEN, '***'), envUrl: DRUPAL_API_BASE, responseKeys: Object.keys(json) }
        }
      } catch (fetchError: any) {
        console.error(`Drupal fetch error on batch ${batchNumber}:`, fetchError)
        if (batchNumber === 1) {
          debugInfo = { fetchError: fetchError.message, url: url.replace(DRUPAL_AGORA_TOKEN, '***'), envUrl: DRUPAL_API_BASE }
        }
        break
      }

      if (!posts || posts.length === 0) {
        // Include debug info in the final response when no posts found
        if (debugInfo) {
          return NextResponse.json({ 
            success: true, 
            message: `No posts returned from Drupal API.`,
            processedCount: 0,
            batchesProcessed: batchNumber,
            finalOffset: currentOffset,
            multiAreaConflictCount: 0,
            _debug: debugInfo
          })
        }
        break // No more posts to sync
      }

      // Process each post in this batch
      let processedCount = 0
      let skippedNonTransactions = 0
      const multiAreaConflicts: Array<{ id: string; title: string; link: string; practiceAreas: string; assignedType: string; alternativeTypes: string[] }> = []
      for (const post of posts) {
      // ── NEW: Custom API returns nid directly (no UUID indirection) ──
      const drupalNid = post.nid
      const transactionId = `drupal-${drupalNid}`

      // Dedup: skip if already processed in a previous batch
      if (processedIds.has(transactionId)) continue
      processedIds.add(transactionId)

      // ── PRIMARY FILTER: Content Type ("Tipo de Noticia") ──
      // This is the MOST IMPORTANT filter. Drupal's form has:
      //   "- None -", "Transacción", "Acción judicial o extrajudicial",
      //   "Movimiento", "Eventos e iniciativas"
      //
      // ONLY import posts explicitly marked as "Transacción".
      // Posts with null/undefined (Drupal's "- None -") are NOT transactions
      // and must be skipped — they were previously slipping through.
      const tipoNoticia = post.field_tipo_de_noticia
      const tipoLower = (tipoNoticia || '').toLowerCase().trim()
      if (tipoLower !== 'transacción' && tipoLower !== 'transaccion') {
        skippedNonTransactions++
        if (await deleteIfExists(transactionId)) totalDeleted++
        processedCount++
        continue
      }

      // ── ZERO-EVIDENCE GUARDRAIL (v3.2 — July 28 2026) ──
      // Data Entry sometimes marks editorial posts (partner hirings, practice
      // expansions) as "Transacción" in Drupal. These slip past the tipo check
      // above. A REAL transaction always has at least ONE of:
      //   - practice_areas (tells us what kind of deal)
      //   - companies (parties to the transaction)
      //   - monetary value (deal amount)
      //   - firms (legal advisors)
      // If ALL four are empty, it's virtually impossible for this to be a real
      // transaction — skip it to prevent polluting Ágora's analytics.
      const hasAnyEvidence = (
        (post.practice_areas && post.practice_areas.length > 0) ||
        (post.companies && post.companies.length > 0) ||
        (post.monetary && post.monetary.total_usd > 0) ||
        (post.firms && post.firms.length > 0)
      )
      if (!hasAnyEvidence) {
        totalSkippedZeroEvidence++
        if (await deleteIfExists(transactionId)) totalDeleted++
        processedCount++
        continue
      }

      // Extract attributes — custom API returns flat structure
      const title = post.title || 'Transacción sin título'
      
      // Status: field_estado_caso values from custom API
      const rawStatus = post.field_estado_caso
      const status = rawStatus
        ? (rawStatus.toLowerCase().includes('cerrad') || rawStatus.toLowerCase().includes('closed') ? 'Cerrado' 
          : rawStatus.toLowerCase().includes('progres') || rawStatus.toLowerCase().includes('ongoing') || rawStatus.toLowerCase().includes('on-going') ? 'En progreso' 
          : rawStatus)
        : 'Completada'
      
      // Dates — custom API returns ISO dates directly
      const dateAnnouncedStr = post.field_fecha_firma || post.created
      const dateClosedStr = post.field_fecha_cierre
      
      // Excerpt — preserve HTML formatting from Drupal's body field
      // Keep structural/formatting tags (p, strong, b, em, h2-h4, ul, ol, li, br)
      // Strip only dangerous/irrelevant tags (script, style, iframe, img, etc.)
      let excerpt: string | null = null
      const bodySource = post.body || ''
      if (bodySource) {
        const sanitized = bodySource
          // Remove dangerous tags and their content
          .replace(/<script[\s\S]*?<\/script>/gi, '')
          .replace(/<style[\s\S]*?<\/style>/gi, '')
          .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
          .replace(/<object[\s\S]*?<\/object>/gi, '')
          .replace(/<embed[\s\S]*?<\/embed>/gi, '')
          .replace(/<form[\s\S]*?<\/form>/gi, '')
          // Remove img, input, button tags (self-closing or not)
          .replace(/<img[^>]*\/?>/gi, '')
          .replace(/<input[^>]*\/?>/gi, '')
          .replace(/<button[\s\S]*?<\/button>/gi, '')
          // Remove class/style/id attributes from remaining tags for clean rendering
          .replace(/<(\w+)\s+[^>]*>/g, (match: string, tag: string) => {
            const safeTags = ['p', 'strong', 'b', 'em', 'i', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'br', 'hr', 'blockquote', 'a', 'span', 'div', 'sup', 'sub']
            if (safeTags.includes(tag.toLowerCase())) {
              // Keep href for anchor tags, strip everything else
              if (tag.toLowerCase() === 'a') {
                const hrefMatch = match.match(/href="([^"]*)"/i)
                return hrefMatch ? `<a href="${hrefMatch[1]}" target="_blank" rel="noopener noreferrer">` : '<a>'
              }
              return `<${tag}>`
            }
            return '' // Remove unsupported tags
          })
          // Clean up closing tags for removed elements
          .replace(/<\/(?!p|strong|b|em|i|h[1-6]|ul|ol|li|br|hr|blockquote|a|span|div|sup|sub)\w+>/gi, '')
          // Decode HTML entities
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .trim()
        excerpt = sanitized
      }
      // Fallback to API excerpt if body is empty
      if (!excerpt && post.excerpt) {
        excerpt = `<p>${post.excerpt}</p>`
      }

      // ── PUBLICATION STATUS ──
      // "Caso no publicado" = transactions exclusive to Ágora (not published on LexLatin portal)
      const casoNoPublicado = post.field_caso_no_publicado === true
      const isPublished = !casoNoPublicado

      // ── CLASSIFICATION v3.0: Deterministic by "Áreas de práctica" ──
      // Custom API returns practice_areas as an array of strings directly
      const practiceAreas: string[] = post.practice_areas || []

      // Step 0: Check for manual override (persists through re-syncs)
      const existingTx = await prisma.transaction.findUnique({
        where: { id: transactionId },
        select: { typeOverride: true }
      })

      // Step 1: Deterministic mapping from practice areas
      const { type: mappedType, matchedArea, allMappedTypes } = mapPracticeAreaToType(practiceAreas)

      // ── PORTAL ORIGINAL FILTER (v3.2) ──
      // Data Entry methodology: when a real transaction spans multiple practice areas
      // that resolve to DIFFERENT operation types (e.g., Financiamientos + Emisiones, or M&A + Financiamientos),
      // they create CLONES — one per type — for Ágora to count correctly.
      //
      // Rule: If a post maps to 2+ DISTINCT operation types (allMappedTypes.length >= 2)
      // → it's a multi-type original with clones → SKIP.
      // Posts with multiple areas of the SAME type (e.g., "Corporativo - Adquisiciones" + "Corporativo - Fusiones",
      // both M&A) are NOT conflicts and must be kept.
      if (!existingTx?.typeOverride && allMappedTypes.length >= 2) {
        // This is the multi-type original — skip it, the individual clones are canonical
        skippedPortalOriginals++
        if (await deleteIfExists(transactionId)) totalDeleted++
        processedCount++ // Count as "processed" so pagination advances
        continue
      }

      // ── PHASE 0: NOISE FILTER (runs BEFORE practice area mapping) ──
      // Critical: editorial content (lateral hirings, firm promotions, law firm expansions)
      // often has practice areas like "corporativo - adquisiciones" assigned in Drupal,
      // which would incorrectly classify them as M&A transactions.
      //
      // The noise filter checks the title + body text for editorial signals
      // (nombramientos, fichajes, refuerza equipo, etc.) and only allows
      // classification if genuine transaction evidence is present.
      const titleLower = title.toLowerCase()
      const cleanText = (excerpt || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').toLowerCase()
      const fullTextForNoise = `${titleLower} ${cleanText}`
      
      const isEditorialNoise = !existingTx?.typeOverride && isNonTransactional(titleLower, fullTextForNoise)
      // If editorial noise detected, force "Operación General" regardless of practice area mapping
      let finalType = existingTx?.typeOverride || (isEditorialNoise ? 'Operación General' : mappedType)
      const practiceAreaRaw = practiceAreas.join(', ') || null

      // Track multi-area conflicts for Data Entry review
      if (allMappedTypes.length > 1 && !existingTx?.typeOverride) {
        multiAreaConflicts.push({
          id: transactionId,
          title,
          link: `https://lexlatin.com/node/${drupalNid}`,
          practiceAreas: practiceAreaRaw || '',
          assignedType: finalType,
          alternativeTypes: allMappedTypes.filter(t => t !== finalType)
        })
      }

      // Step 2: Heuristic fallback for posts without matching practice area
      // (only if NOT already forced to Operación General by noise filter)
      if (finalType === 'Operación General' && !isEditorialNoise) {
        // Custom API returns companies with roles directly
        const companyRoles: string[] = (post.companies || [])
          .map((c: any) => c.role)
          .filter((r: string) => r && r !== 'participante')

        const classification = classifyOperationType(title, excerpt, companyRoles)
        if (classification.type !== 'Operación General') {
          finalType = classification.type
        }
      }

      const link = `https://lexlatin.com/node/${drupalNid}`

      // Process Relationships (Industries) — custom API returns industry names directly
      let prismaIndustryId: string | null = null
      const upsertedIndustryIds: string[] = []
      const rawIndustries: string[] = (post.industries || []).map((i: string) => i?.trim()).filter(Boolean)

      // If no industry was found in Drupal, use the weighted classifier
      if (rawIndustries.length === 0) {
        const textToAnalyze = `${title} ${post.body || ''}`
        const guessed = classifyIndustry(textToAnalyze)
        if (guessed) {
          rawIndustries.push(guessed)
        }
      }

      // Upsert all associated industries
      for (const indName of [...new Set(rawIndustries)]) {
        const upsertedIndustry = await prisma.industry.upsert({
          where: { name: indName },
          create: { name: indName },
          update: { name: indName }
        })
        upsertedIndustryIds.push(upsertedIndustry.id)
      }
      prismaIndustryId = upsertedIndustryIds[0] || null

      // Process Countries — custom API returns array of country names
      const countryNames: string[] = post.countries || []
      const combinedCountries = countryNames.length > 0 ? countryNames.join(', ') : null

      // Process Value String (Monto) — custom API returns monetary.total_usd directly
      let transactionValue = 'Valor confidencial'
      let transactionValueNumeric: number | null = null
      if (post.monetary && post.monetary.total_usd) {
        const num = post.monetary.total_usd
        if (num > 0) {
          transactionValueNumeric = num
          if (num >= 1000000) {
            transactionValue = `$${(num / 1000000).toFixed(1)}M`
          } else {
            transactionValue = `$${num.toLocaleString('en-US')}`
          }
        }
      }

      // Upsert Transaction Core
      await prisma.transaction.upsert({
        where: { id: transactionId },
        create: {
          id: transactionId,
          title,
          status,
          type: finalType,
          link,
          country: combinedCountries,
          industryId: prismaIndustryId,
          isPublished,
          practiceArea: practiceAreaRaw,
          dateAnnounced: parseSafeDate(dateAnnouncedStr),
          dateClosed: parseSafeDate(dateClosedStr),
          value: transactionValueNumeric,
          valueString: transactionValue,
          excerpt,
        },
        update: {
          title,
          status,
          type: finalType,
          link,
          country: combinedCountries,
          industryId: prismaIndustryId,
          isPublished,
          practiceArea: practiceAreaRaw,
          dateAnnounced: parseSafeDate(dateAnnouncedStr),
          dateClosed: parseSafeDate(dateClosedStr),
          value: transactionValueNumeric,
          valueString: transactionValue,
          excerpt,
        }
      })

      // ── CLEAR old relations before re-inserting current ones ──
      // When Drupal edits a transaction (e.g., changes firm from Bogotá to Santiago),
      // we must delete old bridge records first, then create fresh ones from current data.
      await Promise.all([
        prisma.transactionAdvisor.deleteMany({ where: { transactionId } }),
        prisma.transactionLawyer.deleteMany({ where: { transactionId } }),
        prisma.transactionCompany.deleteMany({ where: { transactionId } }),
        prisma.transactionIndustry.deleteMany({ where: { transactionId } }),
      ])

      // Link all Industries to Transaction (N:M)
      for (const indId of upsertedIndustryIds) {
        try {
          await prisma.transactionIndustry.upsert({
            where: {
              transactionId_industryId: {
                transactionId,
                industryId: indId,
              }
            },
            create: {
              transactionId,
              industryId: indId,
            },
            update: {}
          })
        } catch (bridgeErr: any) {
          if (!bridgeErr.message?.includes('Unique constraint')) throw bridgeErr
        }
      }

      // Process Firms — custom API returns array of firm name strings
      const firmNames: string[] = post.firms || []
      for (const firmaName of firmNames) {
        if (!firmaName) continue
        
        // Create or update Firm
        const upsertedFirm = await prisma.firm.upsert({
          where: { name: firmaName },
          create: { name: firmaName },
          update: { name: firmaName }
        })
        
        // Link to Transaction
        try {
          await prisma.transactionAdvisor.upsert({
            where: {
              transactionId_firmId_role: {
                transactionId: transactionId,
                firmId: upsertedFirm.id,
                role: 'Asesor Legal'
              }
            },
            create: {
              id: `${transactionId}-${upsertedFirm.id}-${Date.now()}`,
              transactionId: transactionId,
              firmId: upsertedFirm.id,
              role: 'Asesor Legal'
            },
            update: {}
          })
        } catch (bridgeErr: any) {
          if (!bridgeErr.message?.includes('Unique constraint')) throw bridgeErr
        }
      }

      // Process Companies — custom API returns [{name, nid, role}]
      const companies: Array<{name: string; nid: number; role: string}> = post.companies || []
      for (const company of companies) {
        if (!company.name) continue
        
        let companyRole = 'Participante'
        const rawRole = company.role
        if (rawRole && rawRole !== 'participante') {
          // SAFETY: Reject operation type slugs — these are NOT roles
          const OPERATION_TYPE_SLUGS = ['emisiones', 'financiamiento', 'fusiones-y-adquisiciones', 'reestructuraciones', 'litigios', 'arrendamientos']
          if (OPERATION_TYPE_SLUGS.includes(rawRole.toLowerCase())) {
            // Skip — this is an operation type, not a role
          } else {
            // Humanize slug roles to display names
            const roleMap: Record<string, string> = {
              'emisor':'Emisor','colocador-estructurador':'Colocador/Estructurador',
              'comprador-inicial':'Comprador Inicial','suscriptor-lider':'Suscriptor Líder',
              'suscriptor':'Suscriptor','lead-arranger':'Lead Arranger',
              'trustee':'Trustee','fideicomitente':'Fideicomitente',
              'agente-fiduciario':'Agente Fiduciario','prestamista':'Prestamista',
              'prestatario':'Prestatario','asegurador':'Asegurador',
              'lider-sindicato-bancos':'Líder Sindicato Bancos',
              'miembro-sindicato-bancos':'Miembro Sindicato Bancos',
              'comprador':'Comprador','vendedor':'Vendedor','target':'Target',
              'demandado':'Demandado','demandante':'Demandante',
              'deudor':'Deudor','entidad-financiera':'Entidad Financiera','otro':'Otro'
            }
            companyRole = roleMap[rawRole] || rawRole.charAt(0).toUpperCase() + rawRole.slice(1).replace(/-/g, ' ')
          }
        }

        // Create or update Company (use nid as stable ID)
        const companyId = `drupal-company-${company.nid}`
        const upsertedCompany = await prisma.company.upsert({
          where: { id: companyId },
          create: { id: companyId, name: company.name },
          update: { name: company.name }
        })
        
        // Link to Transaction
        try {
          await prisma.transactionCompany.upsert({
            where: {
              transactionId_companyId_role: {
                transactionId: transactionId,
                companyId: upsertedCompany.id,
                role: companyRole
              }
            },
            create: {
              id: `${transactionId}-${upsertedCompany.id}-${Date.now()}`,
              transactionId: transactionId,
              companyId: upsertedCompany.id,
              role: companyRole
            },
            update: {
              role: companyRole
            }
          })
        } catch (bridgeErr: any) {
          if (!bridgeErr.message?.includes('Unique constraint')) throw bridgeErr
        }
      }

      // Process Lawyers — custom API returns array of lawyer name strings
      const lawyerNames: string[] = post.lawyers || []
      for (const abogadoName of lawyerNames) {
        if (!abogadoName) continue
        
        // Create or update Lawyer (use name-based ID since custom API returns names)
        const lawyerId = `drupal-lawyer-${abogadoName.toLowerCase().replace(/[^a-z0-9]/g, '-').substring(0, 60)}`
        const upsertedLawyer = await prisma.lawyer.upsert({
          where: { id: lawyerId },
          create: { id: lawyerId, name: abogadoName },
          update: { name: abogadoName }
        })
        
        // Link to Transaction
        try {
          await prisma.transactionLawyer.upsert({
            where: {
              transactionId_lawyerId_role: {
                transactionId: transactionId,
                lawyerId: upsertedLawyer.id,
                role: 'Abogado Involucrado'
              }
            },
            create: {
              id: `${transactionId}-${upsertedLawyer.id}-${Date.now()}`,
              transactionId: transactionId,
              lawyerId: upsertedLawyer.id,
              role: 'Abogado Involucrado'
            },
            update: {}
          })
        } catch (bridgeErr: any) {
          if (!bridgeErr.message?.includes('Unique constraint')) throw bridgeErr
        }
      }

      processedCount++
      }

      // Track conflicts from this batch
      allConflicts.push(...multiAreaConflicts)
      totalProcessed += processedCount
      totalSkippedNonTransactions += skippedNonTransactions

      // Advance offset for next batch
      currentOffset += BATCH_SIZE

      // If this batch returned fewer than BATCH_SIZE, we've reached the end
      if (posts.length < BATCH_SIZE) {
        break
      }
    }

    // ── 4. Reconciliation: check if Agora transactions were deleted in Drupal (HTTP 404) ──
    try {
      // Build active Drupal ID set from Phase 1 + sequential pages 0..2 (covering top 200-300 changed Drupal nodes with zero gap)
      // Sequential fetching avoids parallel PHP-FPM worker spikes on Drupal/Cloudways
      const activeDrupalIds = new Set<string>(processedIds)
      if (startOffset === 0) {
        for (const p of [0, 1]) {
          try {
            const res = await fetch(`${DRUPAL_API_BASE}?page=${p}&limit=100&status=all`, {
              headers: { 'X-Agora-Token': DRUPAL_AGORA_TOKEN, 'Accept': 'application/json' }
            })
            if (res.ok) {
              const j = await res.json()
              for (const post of j.data || []) {
                if (post?.nid) activeDrupalIds.add(`drupal-${post.nid}`)
              }
            }
          } catch {
            // Ignore transient error on extra page
          }
        }

        // Bulk-touch updatedAt for all active Drupal IDs we just confirmed alive in the API
        // so the rotating 404 checker skips them and focuses strictly on unverified older nodes
        const activeList = Array.from(activeDrupalIds)
        if (activeList.length > 0) {
          await prisma.transaction.updateMany({
            where: { id: { in: activeList } },
            data: { updatedAt: new Date() }
          }).catch(() => {})
        }
      }

      // Focus rotation on transactions from the last 12 months ordered by oldest verification (updatedAt ASC).
      // Ordering by updatedAt ASC prevents re-checking the exact same top-N rows every run and guarantees
      // continuous full coverage of the entire active year (~1,500-2,000 deals) with minimal Drupal CPU load.
      const twelveMonthsAgo = new Date()
      twelveMonthsAgo.setUTCMonth(twelveMonthsAgo.getUTCMonth() - 12)
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)

      const recentUnverifiedTxs = await prisma.transaction.findMany({
        where: {
          id: { startsWith: 'drupal-' },
          updatedAt: { lt: oneDayAgo },
          OR: [
            { dateAnnounced: { gte: twelveMonthsAgo } },
            { dateClosed: { gte: twelveMonthsAgo } },
            { createdAt: { gte: twelveMonthsAgo } },
          ]
        },
        orderBy: { updatedAt: 'asc' },
        take: 15,
        select: { id: true }
      })

      // Filter out any IDs confirmed alive in activeDrupalIds and cap at 6 HEAD checks per 4h run (max 2 concurrent)
      const candidateTxs = recentUnverifiedTxs
        .filter(t => !activeDrupalIds.has(t.id))
        .slice(0, 6)

      for (let i = 0; i < candidateTxs.length; i += 2) {
        const batch = candidateTxs.slice(i, i + 2)
        await Promise.allSettled(
          batch.map(async (tx) => {
            const nid = tx.id.replace('drupal-', '')
            if (!/^\d+$/.test(nid)) return
            try {
              const controller = new AbortController()
              const timeoutId = setTimeout(() => controller.abort(), 15000)
              const res = await fetch(`https://lexlatin.com/node/${nid}`, {
                method: 'HEAD',
                redirect: 'manual',
                signal: controller.signal
              })
              clearTimeout(timeoutId)
              if (res.status === 404) {
                if (await deleteIfExists(tx.id)) {
                  totalDeleted++
                  console.log(`[Cron] Purged deleted Drupal node (404): ${tx.id}`)
                }
              } else if (res.status === 200 || res.status === 301 || res.status === 403) {
                // Touch updatedAt so this node rotates to the back of the 12-month verification queue
                await prisma.transaction.update({
                  where: { id: tx.id },
                  data: { updatedAt: new Date() }
                }).catch(() => {})
              }
            } catch {
              // Ignore timeouts
            }
          })
        )
      }
    } catch (recErr) {
      console.error('[Cron] 404 Reconciliation error:', recErr)
    }

    // Update CronLog with success
    if (cronLogId) {
      try {
        await prisma.cronLog.update({
          where: { id: cronLogId },
          data: {
            status: 'SUCCESS',
            completedAt: new Date(),
            durationMs: Date.now() - cronStartTime,
            recordsProcessed: totalProcessed,
            recordsSkipped: skippedPortalOriginals + totalSkippedNonTransactions + totalSkippedZeroEvidence,
            details: JSON.stringify({
              batchesProcessed: batchNumber,
              finalOffset: currentOffset,
              conflicts: allConflicts.length,
              skippedZeroEvidence: totalSkippedZeroEvidence,
              recordsDeleted: totalDeleted,
            })
          }
        })
      } catch (logErr) {
        console.error('Failed to update CronLog:', logErr)
      }
    }

    return NextResponse.json({ 
      success: true, 
      message: `Synchronized ${totalProcessed} transactions in ${batchNumber} batch(es).${skippedPortalOriginals > 0 ? ` Skipped ${skippedPortalOriginals} portal originals.` : ''}${totalSkippedNonTransactions > 0 ? ` Skipped ${totalSkippedNonTransactions} non-transaction posts.` : ''}${totalSkippedZeroEvidence > 0 ? ` Skipped ${totalSkippedZeroEvidence} zero-evidence posts.` : ''}${totalDeleted > 0 ? ` Deleted ${totalDeleted} obsolete/None records.` : ''}`,
      processedCount: totalProcessed,
      batchesProcessed: batchNumber,
      finalOffset: currentOffset,
      skippedPortalOriginals,
      skippedNonTransactions: totalSkippedNonTransactions,
      skippedZeroEvidence: totalSkippedZeroEvidence,
      recordsDeleted: totalDeleted,
      multiAreaConflicts: allConflicts.length > 0 ? allConflicts : undefined,
      multiAreaConflictCount: allConflicts.length
    })

  } catch (error: any) {
    console.error('ETL Sync Error:', error)

    // Update CronLog with failure
    if (cronLogId) {
      try {
        await prisma.cronLog.update({
          where: { id: cronLogId },
          data: {
            status: 'FAILED',
            completedAt: new Date(),
            durationMs: Date.now() - cronStartTime,
            errorMessage: error.message || 'Unknown error',
          }
        })
      } catch (logErr) {
        console.error('Failed to update CronLog on error:', logErr)
      }
    }

    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}

export async function GET(request: Request) {
  return POST(request)
}
