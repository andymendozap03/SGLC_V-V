import { z } from 'zod';
import { errorCedula, errorContrasena } from '../public/assets/validation.js';
const texto = (maximo, minimo = 1) => z.string().trim().min(minimo).max(maximo);
const opcional = maximo => z.string().trim().max(maximo).optional().default('');
const fechaNacimiento = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida').refine(valor => {
  const fecha = new Date(valor + 'T00:00:00Z');
  return !Number.isNaN(fecha.valueOf()) && fecha.toISOString().slice(0, 10) === valor && valor <= new Date().toISOString().slice(0, 10) && valor >= '1900-01-01';
}, 'La fecha de nacimiento debe ser válida y no futura');
const objetoPersona = z.object({
  tipoDocumento: z.enum(['cedula', 'pasaporte', 'otro']),
  numeroDocumento: texto(25).regex(/^[\p{L}\p{N}-]+$/u, 'Documento inválido'),
  nombres: texto(150), apellidos: texto(150), fechaNacimiento: fechaNacimiento,
  sexo: z.enum(['femenino', 'masculino', 'intersexual', 'no_informado']),
  direccion: opcional(250), telefono: opcional(25).refine(valor => !valor || /^[+\d\s()-]{5,25}$/.test(valor), 'Teléfono inválido'),
  correo: z.union([z.email().max(254), z.literal('')]).optional().default('')
}).strict();
function validarDocumento(datos, contexto) {
  if (datos.tipoDocumento === 'cedula') {
    const mensaje = errorCedula(datos.numeroDocumento);
    if (mensaje) contexto.addIssue({ code: 'custom', path: ['numeroDocumento'], message: mensaje });
  }
}
export const esquemaPersona = objetoPersona.superRefine(validarDocumento);
export const esquemaDocumento = objetoPersona.pick({ tipoDocumento: true, numeroDocumento: true }).superRefine(validarDocumento);
export const esquemaRegistro = objetoPersona.extend({
  nombreUsuario: texto(50, 3).regex(/^[a-zA-Z0-9._-]+$/, 'Usa letras, números, punto, guion o guion bajo').transform(valor => valor.toLowerCase()),
  contrasena: z.string().superRefine((valor,contexto) => { const mensaje = errorContrasena(valor); if (mensaje) contexto.addIssue({ code:'custom', message: mensaje }); }),
  confirmarContrasena: z.string()
}).superRefine(validarDocumento).refine(valor => valor.contrasena === valor.confirmarContrasena, { message: 'Las contraseñas no coinciden', path: ['confirmarContrasena'] });
export const esquemaAcceso = z.object({ nombreUsuario: texto(50).transform(valor => valor.toLowerCase()), contrasena: z.string().min(1).max(200) }).strict();
export const esquemaIdentificador = z.coerce.number().int().positive().max(2147483647);
export const esquemaBusqueda = z.object({
  q: z.string().trim().max(100).default(''), page: z.coerce.number().int().min(1).max(100000).default(1),
  estado: z.enum(['todos', 'activos', 'inactivos']).default('todos')
});

export const esquemaEstadoPaciente = z.object({ activo: z.boolean() }).strict();
