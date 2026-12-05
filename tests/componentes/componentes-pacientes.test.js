import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

import { crearAplicacion } from '../../src/app.js';

// ======================================================
// Configuración general
// ======================================================

const CONTRASENA = 'MiClaveSegura!2026';

const pacienteValido = {
    tipoDocumento: 'cedula',
    numeroDocumento: '1710034065',
    nombres: 'Ana',
    apellidos: 'Mendoza',
    fechaNacimiento: '2000-02-29',
    sexo: 'femenino',
    telefono: '0991234567',
    correo: 'ana@example.test',
    direccion: 'Quevedo'
};

// ======================================================
// Auxiliar para iniciar servidor
// ======================================================

async function iniciarServidor(conexiones) {
    const aplicacion = crearAplicacion({
        conexiones,
        secreto: 'clave-super-segura-para-pruebas-2026-abcdef',
        limitarIntentos: false
    });

    const servidor = aplicacion.listen(0, '127.0.0.1');

    await new Promise((resolver) => {
        servidor.once('listening', resolver);
    });

    return {
        servidor,
        url: `http://127.0.0.1:${servidor.address().port}`
    };
}

// ======================================================
// Auxiliar para cerrar servidor
// ======================================================

async function cerrarServidor(servidor) {
    await new Promise((resolver) => {
        servidor.close(resolver);
    });
}

// ======================================================
// Auxiliar para iniciar sesión
// ======================================================

async function obtenerCookieSesion(url) {
    const respuesta = await fetch(`${url}/api/auth/login`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Origin': 'http://localhost:3000'
        },
        body: JSON.stringify({
            nombreUsuario: 'ana2026',
            contrasena: CONTRASENA
        })
    });

    assert.equal(respuesta.status, 200);

    const cookie = respuesta.headers.get('set-cookie');

    assert.notEqual(cookie, null);

    return cookie.split(';')[0];
}

// ======================================================
// PU-17 - GET /api/pacientes
// ======================================================

test('PU-17-CP-01 - Consulta de pacientes autorizada', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    const conexiones = {
        query: async (consulta) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            nombreUsuario: 'ana2026',
                            permisos: [{
                                modulo: 'pacientes',
                                accion: 'consultar',
                                alcance: 'todos'
                            }]
                        }
                    }]
                };
            }

            if (consulta.includes('fn_buscar_pacientes')) {
                return {
                    rows: [{
                        resultado: {
                            items: [{
                                idPaciente: 1,
                                nombres: 'Ana',
                                apellidos: 'Mendoza'
                            }],
                            pagina: 1
                        }
                    }]
                };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes?q=Ana&page=1&estado=todos`,
            {
                headers: {
                    'Cookie': cookie
                }
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);
        assert.equal(datos.items.length, 1);
        assert.equal(datos.items[0].nombres, 'Ana');

    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-17-CP-02 - Consulta sin sesión devuelve 401', async () => {
    const conexiones = {
        query: async () => {
            throw new Error(
                'No debe consultar la base sin autenticación'
            );
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(
            `${url}/api/pacientes?q=&page=1&estado=todos`
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 401);
        assert.equal(
            datos.message,
            'Inicia sesión para continuar.'
        );

    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-17-CP-03 - Usuario sin permiso de consulta devuelve 403', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    const conexiones = {
        query: async (consulta) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            permisos: []
                        }
                    }]
                };
            }

            throw new Error(
                'No debe consultar pacientes sin permiso'
            );
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes?q=&page=1&estado=todos`,
            {
                headers: {
                    'Cookie': cookie
                }
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 403);
        assert.equal(
            datos.message,
            'No tienes permiso para esta acción.'
        );

    } finally {
        await cerrarServidor(servidor);
    }
});

// ======================================================
// PU-18 - GET /api/pacientes/:id
// ======================================================

test('PU-18-CP-01 - Consulta de paciente existente', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    const conexiones = {
        query: async (consulta) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            permisos: [{
                                modulo: 'pacientes',
                                accion: 'consultar',
                                alcance: 'todos'
                            }]
                        }
                    }]
                };
            }

            if (consulta.includes('fn_obtener_paciente')) {
                return {
                    rows: [{
                        paciente: {
                            idPaciente: 15,
                            nombres: 'Ana',
                            apellidos: 'Mendoza'
                        }
                    }]
                };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes/15`,
            {
                headers: {
                    'Cookie': cookie
                }
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);
        assert.equal(datos.idPaciente, 15);
        assert.equal(datos.nombres, 'Ana');

    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-18-CP-02 - Paciente inexistente devuelve 404', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    const conexiones = {
        query: async (consulta) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            permisos: [{
                                modulo: 'pacientes',
                                accion: 'consultar',
                                alcance: 'todos'
                            }]
                        }
                    }]
                };
            }

            if (consulta.includes('fn_obtener_paciente')) {
                return {
                    rows: [{
                        paciente: null
                    }]
                };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes/9999`,
            {
                headers: {
                    'Cookie': cookie
                }
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 404);
        assert.equal(
            datos.message,
            'Paciente no encontrado.'
        );

    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-18-CP-03 - Identificador inválido devuelve 400', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    const conexiones = {
        query: async (consulta) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            permisos: [{
                                modulo: 'pacientes',
                                accion: 'consultar',
                                alcance: 'todos'
                            }]
                        }
                    }]
                };
            }

            throw new Error(
                'No debe consultar con un identificador inválido'
            );
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes/0`,
            {
                headers: {
                    'Cookie': cookie
                }
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 400);
        assert.equal(
            datos.message,
            'Revisa los datos del formulario.'
        );

    } finally {
        await cerrarServidor(servidor);
    }
});

// ======================================================
// PU-19 - POST /api/pacientes
// ======================================================

test('PU-19-CP-01 - Registro de paciente válido devuelve 201', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    let guardadoEjecutado = false;

    const conexiones = {
        query: async (consulta) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            permisos: [{
                                modulo: 'pacientes',
                                accion: 'crear',
                                alcance: 'todos'
                            }]
                        }
                    }]
                };
            }

            if (consulta.includes('sp_guardar_paciente')) {
                guardadoEjecutado = true;

                return {
                    rows: [{
                        p_resultado: 25
                    }]
                };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Origin': 'http://localhost:3000',
                    'Cookie': cookie
                },
                body: JSON.stringify(pacienteValido)
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 201);
        assert.equal(datos.idPaciente, 25);
        assert.equal(guardadoEjecutado, true);

    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-19-CP-02 - Datos inválidos del paciente devuelven 400', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    let guardadoEjecutado = false;

    const conexiones = {
        query: async (consulta) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            permisos: [{
                                modulo: 'pacientes',
                                accion: 'crear',
                                alcance: 'todos'
                            }]
                        }
                    }]
                };
            }

            if (consulta.includes('sp_guardar_paciente')) {
                guardadoEjecutado = true;

                return {
                    rows: [{
                        p_resultado: 25
                    }]
                };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Origin': 'http://localhost:3000',
                    'Cookie': cookie
                },
                body: JSON.stringify({
                    ...pacienteValido,
                    correo: 'correo-invalido'
                })
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 400);
        assert.equal(
            datos.message,
            'Revisa los datos del formulario.'
        );
        assert.equal(guardadoEjecutado, false);

    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-19-CP-03 - Usuario sin permiso para crear paciente devuelve 403', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    const conexiones = {
        query: async (consulta) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            permisos: []
                        }
                    }]
                };
            }

            throw new Error(
                'No debe guardar el paciente sin permiso'
            );
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Origin': 'http://localhost:3000',
                    'Cookie': cookie
                },
                body: JSON.stringify(pacienteValido)
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 403);
        assert.equal(
            datos.message,
            'No tienes permiso para esta acción.'
        );

    } finally {
        await cerrarServidor(servidor);
    }
});

// ======================================================
// PU-20 - PATCH /api/pacientes/:id/estado
// ======================================================

test('PU-20-CP-01 - Cambio de estado válido del paciente', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    let estadoActualizado = false;

    const conexiones = {
        query: async (consulta, parametros) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            permisos: [{
                                modulo: 'pacientes',
                                accion: 'activar',
                                alcance: 'todos'
                            }]
                        }
                    }]
                };
            }

            if (consulta.includes('sp_cambiar_estado_paciente')) {
                estadoActualizado = true;

                assert.equal(parametros[0], 1);
                assert.equal(parametros[1], 15);
                assert.equal(parametros[2], false);

                return { rows: [] };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes/15/estado`,
            {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Origin': 'http://localhost:3000',
                    'Cookie': cookie
                },
                body: JSON.stringify({
                    activo: false
                })
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);
        assert.equal(
            datos.message,
            'Estado actualizado.'
        );
        assert.equal(estadoActualizado, true);

    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-20-CP-02 - Estado no booleano devuelve 400', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    let cambioEjecutado = false;

    const conexiones = {
        query: async (consulta) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            permisos: [{
                                modulo: 'pacientes',
                                accion: 'activar',
                                alcance: 'todos'
                            }]
                        }
                    }]
                };
            }

            if (consulta.includes('sp_cambiar_estado_paciente')) {
                cambioEjecutado = true;
                return { rows: [] };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes/15/estado`,
            {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Origin': 'http://localhost:3000',
                    'Cookie': cookie
                },
                body: JSON.stringify({
                    activo: 'si'
                })
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 400);
        assert.equal(
            datos.message,
            'Revisa los datos del formulario.'
        );
        assert.equal(cambioEjecutado, false);

    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-20-CP-03 - Usuario sin permiso para cambiar estado devuelve 403', async () => {
    const hash = await bcrypt.hash(CONTRASENA, 12);

    const conexiones = {
        query: async (consulta) => {
            if (consulta.includes('fn_usuario_login')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            contrasenaHash: hash
                        }
                    }]
                };
            }

            if (consulta.includes('sp_registrar_acceso')) {
                return { rows: [] };
            }

            if (consulta.includes('fn_usuario_sesion')) {
                return {
                    rows: [{
                        usuario: {
                            idUsuario: 1,
                            permisos: []
                        }
                    }]
                };
            }

            throw new Error(
                'No debe cambiar el estado sin permiso'
            );
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const cookie = await obtenerCookieSesion(url);

        const respuesta = await fetch(
            `${url}/api/pacientes/15/estado`,
            {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Origin': 'http://localhost:3000',
                    'Cookie': cookie
                },
                body: JSON.stringify({
                    activo: false
                })
            }
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 403);
        assert.equal(
            datos.message,
            'No tienes permiso para esta acción.'
        );

    } finally {
        await cerrarServidor(servidor);
    }
});
