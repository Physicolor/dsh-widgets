import { defineWidget, widgetText } from 'dsh-widgets/client'

const name = () => widgetText('widget.steps-per-turn.name')
export default defineWidget({
  id: 'steps-per-turn',
  name,
  desc: () => widgetText('widget.steps-per-turn.desc'),
  builtin: false,
  sizes: ['2x2'],
  render: stats => ({
    title: name(),
    value: stats.turns > 0 ? (stats.steps / stats.turns).toFixed(1) : '—',
  }),
})
