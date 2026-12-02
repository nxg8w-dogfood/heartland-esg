// The "Tjek tallene" table, on every page that shows a figure the smell test questions
// (src/calc/plausibility.ts). Oversigt shows the whole account's; a category page shows its own,
// so the reader meets the warning where the wrong number is entered, not one screen away.

import type { Implausible } from '../calc/plausibility'

export function CheckTheNumbers({ odd, id }: { odd: readonly Implausible[]; id: string }) {
  if (odd.length === 0) return null
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>Tjek tallene</h2>
      <p className="warning">
        {odd.length === 1 ? 'Ét tal ser forkert ud' : `${odd.length} tal ser forkerte ud`}. Regnestykket
        er rigtigt, så det er som regel en enhed i de data, der er læst ind — typisk en faktor
        tusind. Tallene tæller med i regnskabet, indtil nogen retter dem.
      </p>
      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">Tal, der bør ses efter</caption>
          <thead>
            <tr>
              <th scope="col">Hvor</th>
              <th scope="col">Tal</th>
              <th scope="col">Hvad det ville betyde</th>
              <th scope="col">Tjek</th>
            </tr>
          </thead>
          <tbody>
            {odd.map((w) => (
              <tr key={`${w.where} ${w.value}`}>
                <th scope="row">{w.where}</th>
                <td className="num">{w.value}</td>
                <td>{w.means}</td>
                <td>{w.check}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
