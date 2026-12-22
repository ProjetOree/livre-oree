// En-tête Typst pour le format A4 imprimable (titres courants par volume / chapitre)
#set page(
  paper: "a4",
  margin: (top: 22mm, bottom: 22mm, left: 20mm, right: 20mm),
  header: context {
    let hs = query(heading.where(level: 2).before(here()))
    if hs.len() > 0 and counter(page).get().first() > 2 [
      #set text(size: 8.5pt, fill: rgb("#5d5148"))
      #hs.last().body
      #h(1fr)
      Orée
      #v(-4pt)
      #line(length: 100%, stroke: 0.4pt + rgb("#c8bcad"))
    ]
  },
  footer: context {
    if counter(page).get().first() > 1 [
      #set text(size: 8.5pt, fill: rgb("#5d5148"))
      #h(1fr)
      #counter(page).display("1 / 1", both: true)
      #h(1fr)
    ]
  },
)
#set text(lang: "fr", size: 10.5pt, fill: rgb("#1f1b18"))
#set par(justify: true, leading: 0.72em)
