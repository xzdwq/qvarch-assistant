/** The AI's profile an extension's question goes to: by its name, else the only one (several — the text must not go to a wrong one). */
export function pickProfile(list: ReadonlyArray<{ id: string; name: string }>, wanted?: string): string {
  if (!list.length) throw new Error('Добавьте профиль ИИ в настройках')
  const name = wanted?.trim().toLowerCase()
  const found = name ? list.find((p) => p.name.trim().toLowerCase() === name) : list.length === 1 ? list[0] : undefined
  if (!found) throw new Error(`${name ? `Нет профиля ИИ «${wanted!.trim()}»` : 'Профилей ИИ несколько'} — укажи profile: ${list.map((p) => p.name).join(', ')}`)
  return found.id
}
