import { StyleSheet, View } from 'react-native'

import { vote } from '@/data/actions'
import { useWorkspace } from '@/data/workspace'
import { ownVote, score, scoreText } from '@/domain/discussions'
import type { Votes as VoteLists } from '@/domain/types'
import { colors, radius } from '@/theme/tokens'

import { IconButton } from './button'
import { tapFeedback } from './haptics'
import { showError } from './notice'
import { T } from './text'

type Props = { discussion: string; number: number; item: VoteLists; closed: boolean }
export function Votes({ discussion, number, item, closed }: Props) {
  const { profile } = useWorkspace()
  const own = ownVote(item, profile.name)
  const total = score(item)
  async function choose(choice: 1 | -1) {
    tapFeedback()
    const result = await vote(discussion, number, own === choice ? 0 : choice)
    if (!result.ok) showError(result.message)
  }
  return (
    <View role="group" aria-label="Bewertung" style={styles.group}>
      <IconButton label="Dafür stimmen" icon="up" size={16} selected={own === 1} disabled={closed} onPress={() => { void choose(1) }} />
      <T variant="small" aria-label={`${scoreText(total)} ${Math.abs(total) === 1 ? 'Punkt' : 'Punkte'}`} style={styles.score}>{scoreText(total)}</T>
      <IconButton label="Dagegen stimmen" icon="down" size={16} selected={own === -1} disabled={closed} onPress={() => { void choose(-1) }} />
    </View>
  )
}
const styles = StyleSheet.create({
  group: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: radius.full, backgroundColor: colors.muted },
  score: { minWidth: 20, textAlign: 'center', fontWeight: '600', fontVariant: ['tabular-nums'] }
})
