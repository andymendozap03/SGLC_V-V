import { z } from 'zod';
import { cedulaError, passwordError } from '../public/assets/validation.js';
const text = (max, min = 1) => z.string().trim().min(min).max(max);
const optional = max => z.string().trim().max(max).optional().default('');
const birthday = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida').refine(value => {
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value && value <= new Date().toISOString().slice(0, 10) && value >= '1900-01-01';
}, 'La fecha de nacimiento debe ser válida y no futura');
const personaObject = z.object({
  tipoDocumento: z.enum(['cedula', 'pasaporte', 'otro']),
  numeroDocumento: text(25).regex(/^[\p{L}\p{N}-]+$/u, 'Documento inválido'),
  nombres: text(150), apellidos: text(150), fechaNacimiento: birthday,
  sexo: z.enum(['femenino', 'masculino', 'intersexual', 'no_informado']),
  direccion: optional(250), telefono: optional(25).refine(v => !v || /^[+\d\s()-]{5,25}$/.test(v), 'Teléfono inválido'),
  correo: z.union([z.email().max(254), z.literal('')]).optional().default('')
}).strict();
function validateDocument(data, ctx) {
  if (data.tipoDocumento === 'cedula') {
    const message = cedulaError(data.numeroDocumento);
    if (message) ctx.addIssue({ code: 'custom', path: ['numeroDocumento'], message });
  }
}
export const personaSchema = personaObject.superRefine(validateDocument);
export const documentoSchema = personaObject.pick({ tipoDocumento: true, numeroDocumento: true }).superRefine(validateDocument);
export const registerSchema = personaObject.extend({
  nombreUsuario: text(50, 3).regex(/^[a-zA-Z0-9._-]+$/, 'Usa letras, números, punto, guion o guion bajo').transform(v => v.toLowerCase()),
  contrasena: z.string().superRefine((v,ctx) => { const message = passwordError(v); if (message) ctx.addIssue({ code:'custom', message }); }),
  confirmarContrasena: z.string()
}).superRefine(validateDocument).refine(v => v.contrasena === v.confirmarContrasena, { message: 'Las contraseñas no coinciden', path: ['confirmarContrasena'] });
export const loginSchema = z.object({ nombreUsuario: text(50).transform(v => v.toLowerCase()), contrasena: z.string().min(1).max(200) }).strict();
export const idSchema = z.coerce.number().int().positive().max(2147483647);
export const searchSchema = z.object({
  q: z.string().trim().max(100).default(''), page: z.coerce.number().int().min(1).max(100000).default(1),
  estado: z.enum(['todos', 'activos', 'inactivos']).default('todos')
});

export const estadoPacienteSchema = z.object({ activo: z.boolean() }).strict();
