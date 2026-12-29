const DIA = 24 * 60 * 60 * 1000

// O Piauí fica em UTC-3 o ano todo.
export const inicioDoDia = (dia: string) => new Date(`${dia}T00:00:00-03:00`)
export const fimDoDia = (dia: string) => new Date(inicioDoDia(dia).getTime() + DIA)
export const hoje = (agora = new Date()) =>
  new Date(agora.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10)
