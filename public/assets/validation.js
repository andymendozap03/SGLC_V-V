// Reglas compartidas por el navegador y la API: no se altera la contraseña escrita.
export function errorCedula(valor) {
  if (!/^\d{10}$/.test(valor)) return 'La cédula ecuatoriana debe contener exactamente 10 dígitos.';
  const provincia = Number(valor.slice(0, 2));
  if (!((provincia >= 1 && provincia <= 24) || provincia === 30)) return 'La cédula debe iniciar con un código de provincia entre 01 y 24, o 30 para el exterior.';
  if (Number(valor[2]) > 5 || (provincia === 30 && !['4', '5'].includes(valor[2]))) return 'El tercer dígito de la cédula no es válido.';
  let suma = 0;
  for (let indice = 0; indice < 9; indice++) { let digito = Number(valor[indice]) * (indice % 2 === 0 ? 2 : 1); if (digito > 9) digito -= 9; suma += digito; }
  if ((10 - suma % 10) % 10 !== Number(valor[9])) return 'La cédula no es válida: revisa los números y el dígito verificador.';
  return '';
}
export function errorContrasena(valor) {
  if (Array.from(valor).length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (new TextEncoder().encode(valor).length > 72) return 'La contraseña es demasiado larga: admite hasta 72 bytes; las tildes y emojis ocupan más de uno.';
  return '';
}
export function seguridadContrasena(valor) {
  if (!valor) return { nivel: 0, etiqueta: 'Sin evaluar' };
  if (errorContrasena(valor)) return { nivel: 1, etiqueta: 'No cumple los requisitos' };
  const longitud = Array.from(valor).length;
  const grupos = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}]/u].filter(regla => regla.test(valor)).length;
  const predecible = /^(.)\1+$/u.test(valor) || /^(?:1234567890|abcdefghij|password|contrase[ñn]a|qwerty)/i.test(valor);
  if (predecible) return { nivel: 1, etiqueta: 'Baja' };
  if (longitud >= 16 && grupos >= 3) return { nivel: 4, etiqueta: 'Alta' };
  if ((longitud >= 12 && grupos >= 3) || (longitud >= 16 && grupos >= 2)) return { nivel: 3, etiqueta: 'Buena' };
  if (grupos >= 2 || longitud >= 14) return { nivel: 2, etiqueta: 'Regular' };
  return { nivel: 1, etiqueta: 'Baja' };
}
