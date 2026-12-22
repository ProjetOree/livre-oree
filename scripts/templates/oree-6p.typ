// En-tête Typst pour liseuses 6" / 7" (105 x 140 mm, marges serrées 7 mm)
#set page(
  width: 105mm,
  height: 140mm,
  margin: (top: 9mm, bottom: 9mm, left: 7mm, right: 7mm),
  footer: context {
    if counter(page).get().first() > 1 [
      #set text(size: 7pt, fill: rgb("#333333"))
      #h(1fr)
      #counter(page).display("1 / 1", both: true)
      #h(1fr)
    ]
  },
)
#set text(lang: "fr", size: 8.6pt, fill: rgb("#000000"))
#set par(justify: false, leading: 0.65em)
#show heading.where(level: 1): set text(size: 13pt)
#show heading.where(level: 2): set text(size: 10.8pt)
#show heading.where(level: 3): set text(size: 9.5pt)
