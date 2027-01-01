// The two half-orbits have evenly spaced label rows, independent of planet spacing.
function orbit(nodes) {
  const grouped = [...nodes].sort((a, b) => a.family.localeCompare(b.family) || b.plays - a.plays)
  return new Map(grouped.map((artist, i) => {
    const angle = (i + .5) * 2 * Math.PI / grouped.length
    const left = angle > Math.PI
    const row = left ? grouped.length - 1 - i : i
    const rows = left ? Math.floor(grouped.length / 2) : Math.ceil(grouped.length / 2)
    const x = Math.round(250 + 220 * Math.sin(angle))
    const y = Math.round(250 - 220 * Math.cos(angle))
    const labelY = rows > 1 ? Math.round(20 + row * 460 / (rows - 1)) : 250
    return [artist.id, {artist, x, y, left, labelY}]
  }))
}

export function network(report, {esc, num, date, color, artistActions}) {
  const {nodes, edges} = report.graph
  if (nodes.length < 2 || !edges.length) {
    return '<div class="chartNetwork">No back-to-back plays by different artists in the top 30 for this period.</div>'
  }
  const points = orbit(nodes)
  const maxPlays = Math.max(1, ...nodes.map(node => node.plays))
  const maxCount = Math.max(1, ...edges.map(edge => edge.count))
  const plays = n => num(n) + (n === 1 ? ' play' : ' plays')
  const links = edges.map(({source, target, count, dates}) => {
    const a = points.get(source), b = points.get(target)
    const pair = a.artist.name + ' ↔ ' + b.artist.name
    const total = num(count) + (count === 1 ? ' transition' : ' transitions')
    const examples = dates.map(day => date(day)).join(' · ')
    // Pull short arcs inside the orbit so even adjacent planets leave a clickable line.
    const d = `M${a.x} ${a.y} Q${90 + .32 * (a.x + b.x)} ${90 + .32 * (a.y + b.y)} ${b.x} ${b.y}`
    return {pair, total, examples, d, count}
  })
  const paths = links.map(({pair, total, examples, d, count}, i) => {
    const label = esc(pair + ' · ' + total)
    const weight = count / maxCount
    return `<g role="button" tabindex="0" data-edge="${i}" aria-pressed="${i === 0}" aria-label="${label}"
        data-pair="${esc(pair)}" data-total="${esc(total)}" data-dates="${esc(examples)}">
      <title>${label}</title>
      <path d="${d}" class="netLine" stroke-width="${.6 + weight * 2.8}" stroke-opacity="${.18 + weight * .42}"/>
      <path d="${d}" stroke="transparent" stroke-width="12" vector-effect="non-scaling-stroke" pointer-events="stroke"/>
    </g>`
  }).join('')
  const planets = [...points.values()].map(({artist, x, y, left, labelY}) => {
    const radius = 5 + 10 * Math.sqrt(artist.plays / maxPlays)
    const active = artist.id === edges[0].source || artist.id === edges[0].target
    const title = esc('Fly to ' + artist.name + ' · ' + artist.family + ' · ' + plays(artist.plays))
    const name = artist.name.length > 19 ? artist.name.slice(0, 18) + '…' : artist.name
    const outerX = Math.round(1.1 * x - 25), outerY = Math.round(1.1 * y - 25)
    return `<g role="button" tabindex="0" data-artist="${esc(artist.id)}" aria-label="${title}"
        class="netPlanet${active ? ' netActive' : ''}" color="${esc(color(artist.family))}">
      <title>${title}</title>
      <g class="netLabel">
        <path d="M${x} ${y} L${outerX} ${outerY} Q${left ? 0 : 500} ${outerY} ${left ? -6 : 506} ${labelY}"/>
        <rect x="${left ? -172 : 508}" y="${labelY - 15}" width="164" height="30" fill="transparent"/>
        <text x="${left ? -13 : 513}" y="${labelY + 5}" text-anchor="${left ? 'end' : 'start'}">${esc(name)}</text>
      </g>
      <circle cx="${x}" cy="${y}" r="22" fill="transparent"/>
      <circle cx="${x}" cy="${y}" r="${radius + 4}" class="netRing"/>
      <circle cx="${x}" cy="${y}" r="${radius}" fill="currentColor"/>
      <circle cx="${x}" cy="${y}" r="${radius}" fill="url(#chartNetworkShade)"/>
    </g>`
  }).join('')
  const pairs = links.map(({pair, total, count}, i) =>
    `<button type="button" data-edge="${i}" aria-pressed="${i === 0}" aria-label="${esc(pair + ' · ' + total)}">
      <span>${esc(pair)}</span><small>${esc(num(count))} ×</small></button>`).join('')
  const artists = nodes.map(a =>
    artistActions(a, `<span>${esc(a.name)}</span><small>${esc(plays(a.plays))}</small>`)).join('')
  return `<div class="chartNetwork">
    <svg viewBox="0 0 500 500" role="group" aria-label="Artist connections from consecutive plays">
      <defs><radialGradient id="chartNetworkShade" cx=".28" cy=".24" r=".79">
        <stop stop-color="#fff" stop-opacity=".68"/>
        <stop offset=".48" stop-color="#fff" stop-opacity="0"/>
        <stop offset="1" stop-color="#030303" stop-opacity=".82"/>
      </radialGradient></defs>
      <circle cx="250" cy="250" r="220" stroke="#ffffff30" stroke-width="1" fill="none"/>
      <g fill="none">${paths}</g>${planets}
    </svg>
    <div class="netKey">Larger planets mean more plays. Thicker lines mean more transitions.</div>
    <div class="netEvidence" aria-live="polite" aria-atomic="true">
      <strong>${esc(links[0].pair)}</strong><span>${esc(links[0].total)}</span>
      <small>Example dates · <span>${esc(links[0].examples)}</span></small>
    </div>
    <div class="netLists">
      <details><summary>Connections · ${esc(num(edges.length))}</summary><div>${pairs}</div></details>
      <details><summary>Artists · ${esc(num(nodes.length))}</summary><div>${artists}</div></details>
    </div>
  </div>`
}

export function highlightNetwork(root, edgeIndex, report) {
  const edge = report.graph.edges[edgeIndex]
  const chart = root.querySelector('.chartNetwork')
  if (!edge || !chart) return
  const selected = chart.querySelector(`svg [data-edge="${edgeIndex}"]`)
  if (!selected) return
  for (const link of chart.querySelectorAll('[data-edge]')) {
    link.setAttribute('aria-pressed', String(Number(link.dataset.edge) === edgeIndex))
  }
  for (const node of chart.querySelectorAll('.netPlanet')) {
    const id = node.dataset.artist
    node.classList.toggle('netActive', id === edge.source || id === edge.target)
  }
  const evidence = chart.querySelector('.netEvidence')
  evidence.querySelector('strong').textContent = selected.dataset.pair
  evidence.querySelector('span').textContent = selected.dataset.total
  evidence.querySelector('small span').textContent = selected.dataset.dates
}
