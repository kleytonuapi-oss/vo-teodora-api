export function limparCpf(cpf: string) {
  return cpf.replace(/\D/g, '')
}

export function cpfValido(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false

  const digito = (tamanho: number) => {
    let soma = 0
    for (let i = 0; i < tamanho; i++) soma += Number(cpf[i]) * (tamanho + 1 - i)
    return ((soma * 10) % 11) % 10
  }

  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10])
}
