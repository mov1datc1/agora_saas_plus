import DealmakersClient from './DealmakersClient'

export default function MetricsDealmakersPage() {
  return (
    <div className="flex flex-col h-full space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <DealmakersClient />
    </div>
  )
}
