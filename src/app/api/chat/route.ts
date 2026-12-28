import { openai } from '@ai-sdk/openai'
import { streamText, tool, stepCountIs } from 'ai'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'

// Allow streaming responses up to 30 seconds
export const maxDuration = 30

export async function POST(req: Request) {
  try {
    // Auth & Rate Limiting Check
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user?.email) {
      return new NextResponse('Unauthorized', { status: 401 })
    }

    const dbUser = await prisma.user.findUnique({
      where: { email: user.email },
      include: { subscription: true }
    })

    const isAdmin = dbUser?.role === 'ADMIN' || dbUser?.role === 'SUPERADMIN'
    if (!dbUser || (dbUser.subscription?.status !== 'ACTIVE' && dbUser.subscription?.status !== 'TRIAL' && !isAdmin)) {
      return new NextResponse('Debes tener una suscripción activa o de prueba para usar Ágora Copilot.', { status: 403 })
    }

    const now = new Date()
    const month = now.getMonth() + 1
    const year = now.getFullYear()

    // Rate Limit: 5 questions per month
    const usage = await prisma.copilotUsage.upsert({
      where: { userId_month_year: { userId: dbUser.id, month, year } },
      create: { userId: dbUser.id, month, year, queries: 1 },
      update: { queries: { increment: 1 } }
    })

    const isTrial = !dbUser.subscription || dbUser.subscription.status === 'TRIAL'

    if (isTrial && usage.queries > 5 && !isAdmin) {
      return new NextResponse('Has alcanzado el límite de 5 consultas mensuales.', { status: 429 })
    }

    const { messages } = await req.json()

    const chatModelId = process.env.OPENAI_CHAT_MODEL || 'gpt-6-luna'
    const isReasoningChatModel = /^(gpt-6|gpt-5|o[134])/.test(chatModelId)

    const result = await streamText({
      model: openai(chatModelId),
      ...(isReasoningChatModel
        ? { providerOptions: { openai: { forceReasoning: true, reasoningEffort: 'low' } } }
        : {}),
      system: 'Eres Ágora Copilot, un asistente financiero experto en el mercado legal y de fusiones y adquisiciones (M&A), financiamientos y emisiones en Latinoamérica. Tienes acceso a la base de datos de Ágora. Tu tarea es responder a las preguntas del usuario ejecutando las herramientas disponibles para buscar datos exactos y luego presentar un reporte profesional. Si el usuario pide un reporte, dale formato Markdown con tablas claras. Siempre sé profesional y habla en español.',
      messages,
      stopWhen: stepCountIs(5),
      tools: {
        getTopFirms: tool({
          description: 'Obtiene las firmas legales (despachos) con más operaciones registradas.',
          inputSchema: z.object({
            limit: z.number().optional().describe('Cantidad de firmas a retornar, por defecto 5'),
            year: z.number().optional().describe('Filtra por año específico'),
          }),
          execute: async ({ limit = 5, year }: { limit?: number, year?: number }) => {
            const dateFilter = year ? {
              transaction: {
                dateAnnounced: {
                  gte: new Date(`${year}-01-01`),
                  lt: new Date(`${year + 1}-01-01`)
                }
              }
            } : {}

            const firms = await prisma.firm.findMany({
              take: limit,
              orderBy: { transactions: { _count: 'desc' } },
              include: {
                _count: {
                  select: {
                    transactions: { where: dateFilter }
                  }
                }
              }
            })
            return firms.map((f: any) => ({ name: f.name, deals: f._count.transactions })).sort((a: any, b: any) => b.deals - a.deals)
          },
        }),
        getTopIndustries: tool({
          description: 'Obtiene las industrias con más operaciones transaccionales.',
          inputSchema: z.object({
            limit: z.number().optional().describe('Cantidad de industrias a retornar, por defecto 5'),
            year: z.number().optional().describe('Filtra por año específico'),
          }),
          execute: async ({ limit = 5, year }: { limit?: number, year?: number }) => {
            const dateFilter = year ? {
              dateAnnounced: {
                gte: new Date(`${year}-01-01`),
                lt: new Date(`${year + 1}-01-01`)
              }
            } : {}

            const industries = await prisma.industry.findMany({
              include: {
                _count: {
                  select: {
                    transactionLinks: { where: { transaction: dateFilter } },
                    transactions: { where: dateFilter }
                  }
                }
              }
            })
            return industries
              .map((i: any) => ({
                name: i.name,
                deals: Math.max(i._count.transactionLinks || 0, i._count.transactions || 0)
              }))
              .sort((a: any, b: any) => b.deals - a.deals)
              .slice(0, limit)
          },
        }),
        getTopCountries: tool({
          description: 'Obtiene los países con más operaciones transaccionales.',
          inputSchema: z.object({
            limit: z.number().optional().describe('Cantidad de países a retornar, por defecto 5'),
            year: z.number().optional().describe('Filtra por año específico'),
          }),
          execute: async ({ limit = 5, year }: { limit?: number, year?: number }) => {
            const dateFilter = year ? {
              dateAnnounced: {
                gte: new Date(`${year}-01-01`),
                lt: new Date(`${year + 1}-01-01`)
              }
            } : {}

            const transactions = await prisma.transaction.findMany({
              where: {
                country: { not: null },
                ...dateFilter
              },
              select: { country: true }
            })

            const countMap: Record<string, number> = {}
            transactions.forEach((t: any) => {
              if (t.country) {
                const countriesArray = t.country.split(',').map((c: string) => c.trim())
                countriesArray.forEach((c: string) => {
                  countMap[c] = (countMap[c] || 0) + 1
                })
              }
            })

            const sorted = Object.entries(countMap)
              .map(([name, deals]) => ({ name, deals }))
              .sort((a, b) => b.deals - a.deals)
              .slice(0, limit)
            
            return sorted
          },
        })
      },
    })

    return result.toTextStreamResponse()

  } catch (error) {
    console.error('Chat API Error:', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
}
