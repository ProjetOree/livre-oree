// En-tête Typst pour tablettes e-ink 10" / 11,8" avec marge d'annotation stylet (58 mm lignée)
#set page(
  width: 156mm,
  height: 208mm,
  margin: (top: 14mm, bottom: 14mm, left: 10mm, right: 58mm),
  background: place(
    top + right,
    dx: -5mm,
    dy: 14mm,
    box(width: 49mm, height: 180mm)[
      #for i in range(0, 22) {
        place(top + left, dy: i * 8mm)[
          #line(length: 49mm, stroke: (paint: rgb("#c8bcad"), thickness: 0.35pt, dash: "dotted"))
        ]
      }
      #place(top + left, dx: -3mm)[
        #line(start: (0mm, 0mm), end: (0mm, 180mm), stroke: 0.45pt + rgb("#b6aa9c"))
      ]
    ],
  ),
  header: context {
    let hs = query(heading.where(level: 2).before(here()))
    if hs.len() > 0 and counter(page).get().first() > 2 [
      #set text(size: 7.5pt, fill: rgb("#444444"))
      #hs.last().body
      #h(1fr)
      Notes
    ]
  },
  footer: context {
    if counter(page).get().first() > 1 [
      #set text(size: 7.5pt, fill: rgb("#444444"))
      #counter(page).display("1 / 1", both: true)
    ]
  },
)
#set text(lang: "fr", size: 9pt, fill: rgb("#000000"))
#set par(justify: false, leading: 0.68em)
#show heading.where(level: 1): set text(size: 14pt)
#show heading.where(level: 2): set text(size: 11.5pt)
