import { Button, Input, Sheet, Switch } from 'glisse'
import { useEffect, useState } from 'preact/hooks'
import { SPOTS } from '../model/spots.ts'
import { REQUEST_LIMITS } from '../notify/requests.ts'
import { requestSpot } from './push.ts'

interface Props {
  open: boolean
  selected: string[]
  onChange(ids: string[]): void
  onClose(): void
}

type AskState = 'closed' | 'form' | 'sending' | 'sent'

/** Feuille « Mes spots » : afficher / masquer chaque spot, et proposer un nouveau spot. */
export function SpotsSheet({ open, selected, onChange, onClose }: Props) {
  const [ask, setAsk] = useState<AskState>('closed')
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', place: '', note: '' })

  // À la fermeture, on repart d'un formulaire propre (sauf texte en cours de saisie).
  useEffect(() => {
    if (!open && (ask === 'sent' || ask === 'sending')) setAsk('closed')
  }, [open])

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : SPOTS.map((s) => s.id).filter((x) => x === id || selected.includes(x)))

  const send = async (e: Event) => {
    e.preventDefault()
    if (form.name.trim().length < 2) return setError('Donne au moins un nom au spot.')
    setError('')
    setAsk('sending')
    try {
      await requestSpot(form)
      setForm({ name: '', place: '', note: '' })
      setAsk('sent')
    } catch (err) {
      setError(err instanceof Error && err.message === 'trop' ? 'Une demande par minute, réessaie dans un instant.' : 'Envoi impossible, réessaie plus tard.')
      setAsk('form')
    }
  }

  const set = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value })

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Mes spots"
      action={<Button onClick={onClose}>OK</Button>}
    >
      <ul class="group" aria-label="Spots affichés">
        {SPOTS.map((s) => (
          <li>
            <label class="row">
              <span class="row-text">
                <span class="row-title">{s.name}</span>
                <span class="row-sub">{s.about}</span>
              </span>
              <Switch checked={selected.includes(s.id)} onCheckedChange={() => toggle(s.id)} />
            </label>
          </li>
        ))}
      </ul>
      <p class="group-note">Les spots masqués disparaissent aussi des notifications.</p>

      <div class="group">
        {ask === 'closed' && (
          <Button className="row-btn" onClick={() => setAsk('form')}>
            Proposer un spot
          </Button>
        )}
        {ask === 'sent' && (
          <div class="row">
            <span class="row-text">
              <span class="row-title">Merci !</span>
              <span class="row-sub">Je règle chaque spot à la main, il arrivera dans la liste.</span>
            </span>
            <Button size="sm" onClick={() => setAsk('form')}>
              Un autre
            </Button>
          </div>
        )}
        {(ask === 'form' || ask === 'sending') && (
          <form class="ask" onSubmit={(e) => void send(e)}>
            <label>
              <span>Nom du spot</span>
              <Input required placeholder="Ex. skatepark de Renens" autoComplete="off" value={form.name} maxLength={REQUEST_LIMITS.name} onValueChange={set('name')} />
            </label>
            <label>
              <span>Où ?</span>
              <Input placeholder="Adresse ou lien Google Maps" autoComplete="off" value={form.place} maxLength={REQUEST_LIMITS.place} onValueChange={set('place')} />
            </label>
            <label>
              <span>Infos utiles</span>
              <textarea rows={3} placeholder="Bowl, park, rue… Couvert, à l’ombre, éclairé, horaires" value={form.note} maxLength={REQUEST_LIMITS.note} onInput={(e) => set('note')(e.currentTarget.value)} />
            </label>
            {error && <p class="ask-error">{error}</p>}
            <div class="ask-actions">
              <Button onClick={() => setAsk('closed')}>Annuler</Button>
              <Button type="submit" variant="filled" loading={ask === 'sending'}>
                Envoyer
              </Button>
            </div>
          </form>
        )}
      </div>
    </Sheet>
  )
}
