import { evaluate, type Plan, type Source } from './engine'
let source: Source
self.onmessage = ({
  data,
}: {
  data: { id: number; source?: Source; plan: Plan; gate: { gate: boolean; gamma: number[] } }
}) => {
  if (data.source) source = data.source
  self.postMessage({ id: data.id, outcome: evaluate(data.plan, source, data.gate) })
}
