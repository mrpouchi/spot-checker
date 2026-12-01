/** Fond coloré derrière le verre : Glisse le lit (data-glisse-backdrop) pour le courber, même sur Safari. */
export function Backdrop() {
  const base = import.meta.env.BASE_URL
  return (
    <picture>
      <source srcset={`${base}backdrop-dark.jpg`} media="(prefers-color-scheme: dark)" />
      <img class="backdrop" data-glisse-backdrop="" src={`${base}backdrop-light.jpg`} alt="" />
    </picture>
  )
}
