import { buildConversations } from '@/domain/conversations'

import { useWorkspace } from './workspace'

export function useConversations() {
  const { data, profile } = useWorkspace()
  const active = data.konten.filter(member => member.status === 'aktiv').map(member => member.name)
  return buildConversations(profile, data.nachrichten, active)
}
