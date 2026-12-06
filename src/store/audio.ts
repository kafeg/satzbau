// записи носителей к диалогам курса (public/audio): файлом целиком — так Safari играет и офлайн, из кэша версии
export async function record(file: string): Promise<Blob> {
  const r = await fetch(`${import.meta.env.BASE_URL}audio/${file}`)
  if (!r.ok) throw new Error(String(r.status))
  return r.blob()
}
