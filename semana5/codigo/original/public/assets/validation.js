// Reglas compartidas por el navegador y la API: no se altera la contraseña escrita.
export function cedulaError(value) {
  if (!/^\d{10}$/.test(value)) return 'La cédula ecuatoriana debe contener exactamente 10 dígitos.';
  const province = Number(value.slice(0, 2));
  if (!((province >= 1 && province <= 24) || province === 30)) return 'La cédula debe iniciar con un código de provincia entre 01 y 24, o 30 para el exterior.';
  if (Number(value[2]) > 5 || (province === 30 && !['4', '5'].includes(value[2]))) return 'El tercer dígito de la cédula no es válido.';
  let sum = 0;
  for (let i = 0; i < 9; i++) { let digit = Number(value[i]) * (i % 2 === 0 ? 2 : 1); if (digit > 9) digit -= 9; sum += digit; }
  if ((10 - sum % 10) % 10 !== Number(value[9])) return 'La cédula no es válida: revisa los números y el dígito verificador.';
  return '';
}
export function passwordError(value) {
  if (Array.from(value).length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (new TextEncoder().encode(value).length > 72) return 'La contraseña es demasiado larga: admite hasta 72 bytes; las tildes y emojis ocupan más de uno.';
  return '';
}
export function passwordStrength(value) {
  if (!value) return { level: 0, label: 'Sin evaluar' };
  if (passwordError(value)) return { level: 1, label: 'No cumple los requisitos' };
  const length = Array.from(value).length;
  const groups = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}]/u].filter(rule => rule.test(value)).length;
  const predictable = /^(.)\1+$/u.test(value) || /^(?:1234567890|abcdefghij|password|contrase[ñn]a|qwerty)/i.test(value);
  if (predictable) return { level: 1, label: 'Baja' };
  if (length >= 16 && groups >= 3) return { level: 4, label: 'Alta' };
  if ((length >= 12 && groups >= 3) || (length >= 16 && groups >= 2)) return { level: 3, label: 'Buena' };
  if (groups >= 2 || length >= 14) return { level: 2, label: 'Regular' };
  return { level: 1, label: 'Baja' };
}
