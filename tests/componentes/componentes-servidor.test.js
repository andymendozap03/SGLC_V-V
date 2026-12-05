import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

import { crearAplicacion } from '../../src/app.js';

// ======================================================
// Función auxiliar para iniciar la aplicación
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

    const puerto = servidor.address().port;

    return {
        servidor,
        url: `http://127.0.0.1:${puerto}`
    };
}

// ======================================================
// Función auxiliar para cerrar el servidor
// ======================================================

async function cerrarServidor(servidor) {
    await new Promise((resolver) => {
        servidor.close(resolver);
    });
}

// ======================================================
// Datos válidos de registro
// ======================================================

const registroValido = {
    tipoDocumento: 'cedula',
    numeroDocumento: '1710034065',
    nombres: 'Ana',
    apellidos: 'Mendoza',
    fechaNacimiento: '2000-02-29',
    sexo: 'femenino',
    telefono: '0991234567',
    correo: 'ana@example.test',
    direccion: 'Quevedo',
    nombreUsuario: 'ana2026',
    contrasena: 'MiClaveSegura!2026',
    confirmarContrasena: 'MiClaveSegura!2026'
};

// ======================================================
// PU-12 - GET /api/auth/status
// ======================================================

test('PU-12-CP-01 - Solicita administrador cuando no existen usuarios', async () => {
    const conexiones = {
        query: async () => ({
            rows: [{ configured: false }]
        })
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/status`);
        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);
        assert.equal(datos.necesitaAdministrador, true);
    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-12-CP-02 - No solicita administrador cuando ya existe un usuario', async () => {
    const conexiones = {
        query: async () => ({
            rows: [{ configured: true }]
        })
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/status`);
        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);
        assert.equal(datos.necesitaAdministrador, false);
    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-12-CP-03 - Consulta el estado mediante la sentencia esperada', async () => {
    let consultaEjecutada = '';

    const conexiones = {
        query: async (consulta) => {
            consultaEjecutada = consulta;

            return {
                rows: [{ configured: false }]
            };
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/status`);

        assert.equal(respuesta.status, 200);
        assert.equal(
            consultaEjecutada.includes('SELECT EXISTS'),
            true
        );
    } finally {
        await cerrarServidor(servidor);
    }
});

// ======================================================
// PU-13 - POST /api/auth/register
// ======================================================

test('PU-13-CP-01 - Registro válido crea el usuario correctamente', async () => {
    let consultaEjecutada = '';

    const conexiones = {
        query: async (consulta) => {
            consultaEjecutada = consulta;

            return {
                rows: [{
                    p_id_usuario: 1,
                    p_es_administrador: true
                }]
            };
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify(registroValido)
        });

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 201);
        assert.equal(datos.esAdministrador, true);
        assert.equal(
            consultaEjecutada.includes('sp_registrar_usuario'),
            true
        );
    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-13-CP-02 - Registro con contraseñas diferentes es rechazado', async () => {
    let llamadasBaseDatos = 0;

    const conexiones = {
        query: async () => {
            llamadasBaseDatos++;
            return { rows: [] };
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify({
                ...registroValido,
                confirmarContrasena: 'OtraClaveSegura!2026'
            })
        });

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 400);
        assert.equal(
            datos.message,
            'Revisa los datos del formulario.'
        );
        assert.equal(llamadasBaseDatos, 0);
    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-13-CP-03 - Registro duplicado devuelve conflicto 409', async () => {
    const conexiones = {
        query: async () => {
            const error = new Error('Registro duplicado');
            error.code = '23505';
            throw error;
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify(registroValido)
        });

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 409);
        assert.equal(
            datos.message,
            'Ya existe una persona con ese documento o una cuenta con ese nombre de usuario.'
        );
    } finally {
        await cerrarServidor(servidor);
    }
});

// ======================================================
// PU-14 - POST /api/auth/login
// ======================================================

test('PU-14-CP-01 - Inicio de sesión con credenciales válidas', async () => {
    const hash = await bcrypt.hash('MiClaveSegura!2026', 12);

    let accesoRegistrado = false;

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
                accesoRegistrado = true;
                return { rows: [] };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify({
                nombreUsuario: 'ana2026',
                contrasena: 'MiClaveSegura!2026'
            })
        });

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);
        assert.equal(datos.message, 'Sesión iniciada.');
        assert.equal(accesoRegistrado, true);
    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-14-CP-02 - Contraseña incorrecta devuelve 401', async () => {
    const hash = await bcrypt.hash('MiClaveSegura!2026', 12);

    const conexiones = {
        query: async () => ({
            rows: [{
                usuario: {
                    idUsuario: 1,
                    contrasenaHash: hash
                }
            }]
        })
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify({
                nombreUsuario: 'ana2026',
                contrasena: 'ClaveIncorrecta2026'
            })
        });

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 401);
        assert.equal(
            datos.message,
            'Usuario o contraseña incorrectos.'
        );
    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-14-CP-03 - Credenciales incompletas son rechazadas antes de consultar la base', async () => {
    let llamadasBaseDatos = 0;

    const conexiones = {
        query: async () => {
            llamadasBaseDatos++;
            return { rows: [] };
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify({
                nombreUsuario: '',
                contrasena: ''
            })
        });

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 400);
        assert.equal(
            datos.message,
            'Revisa los datos del formulario.'
        );
        assert.equal(llamadasBaseDatos, 0);
    } finally {
        await cerrarServidor(servidor);
    }
});

// ======================================================
// PU-15 - GET /api/auth/session
// ======================================================

test('PU-15-CP-01 - Sesión válida devuelve los datos del usuario', async () => {
    const hash = await bcrypt.hash('MiClaveSegura!2026', 12);

    const usuarioSesion = {
        idUsuario: 1,
        nombreUsuario: 'ana2026',
        permisos: []
    };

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
                        usuario: usuarioSesion
                    }]
                };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const login = await fetch(`${url}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify({
                nombreUsuario: 'ana2026',
                contrasena: 'MiClaveSegura!2026'
            })
        });

        assert.equal(login.status, 200);

        const cookie = login.headers.get('set-cookie');

        assert.notEqual(cookie, null);

        const cookieSesion = cookie.split(';')[0];

        const respuesta = await fetch(`${url}/api/auth/session`, {
            headers: {
                'Cookie': cookieSesion
            }
        });

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);
        assert.equal(datos.idUsuario, 1);
        assert.equal(datos.nombreUsuario, 'ana2026');
    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-15-CP-02 - Solicitud sin cookie de sesión devuelve 401', async () => {
    const conexiones = {
        query: async () => {
            throw new Error(
                'La base de datos no debe consultarse sin una sesión válida'
            );
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/session`);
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

test('PU-15-CP-03 - Sesión válida con cuenta no disponible devuelve 401', async () => {
    const hash = await bcrypt.hash('MiClaveSegura!2026', 12);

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
                        usuario: null
                    }]
                };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const login = await fetch(`${url}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify({
                nombreUsuario: 'ana2026',
                contrasena: 'MiClaveSegura!2026'
            })
        });

        const cookie = login.headers.get('set-cookie');

        assert.notEqual(cookie, null);

        const cookieSesion = cookie.split(';')[0];

        const respuesta = await fetch(`${url}/api/auth/session`, {
            headers: {
                'Cookie': cookieSesion
            }
        });

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 401);
        assert.equal(
            datos.message,
            'La cuenta no está disponible.'
        );
    } finally {
        await cerrarServidor(servidor);
    }
});

// ======================================================
// PU-16 - POST /api/auth/logout
// ======================================================

test('PU-16-CP-01 - Cierre de sesión válido', async () => {
    const hash = await bcrypt.hash('MiClaveSegura!2026', 12);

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
                            permisos: []
                        }
                    }]
                };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const login = await fetch(`${url}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify({
                nombreUsuario: 'ana2026',
                contrasena: 'MiClaveSegura!2026'
            })
        });

        assert.equal(login.status, 200);

        const cookie = login.headers.get('set-cookie');

        assert.notEqual(cookie, null);

        const cookieSesion = cookie.split(';')[0];

        const respuesta = await fetch(`${url}/api/auth/logout`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000',
                'Cookie': cookieSesion
            },
            body: JSON.stringify({})
        });

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);
        assert.equal(datos.message, 'Sesión cerrada.');
    } finally {
        await cerrarServidor(servidor);
    }
});

test('PU-16-CP-02 - Cierre de sesión sin autenticación devuelve 401', async () => {
    const conexiones = {
        query: async () => {
            throw new Error(
                'La base de datos no debe consultarse sin sesión'
            );
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const respuesta = await fetch(`${url}/api/auth/logout`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify({})
        });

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

test('PU-16-CP-03 - La sesión revocada no puede volver a utilizarse', async () => {
    const hash = await bcrypt.hash('MiClaveSegura!2026', 12);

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
                            permisos: []
                        }
                    }]
                };
            }

            throw new Error('Consulta inesperada');
        }
    };

    const { servidor, url } = await iniciarServidor(conexiones);

    try {
        const login = await fetch(`${url}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000'
            },
            body: JSON.stringify({
                nombreUsuario: 'ana2026',
                contrasena: 'MiClaveSegura!2026'
            })
        });

        const cookie = login.headers.get('set-cookie');

        assert.notEqual(cookie, null);

        const cookieSesion = cookie.split(';')[0];

        const logout = await fetch(`${url}/api/auth/logout`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'http://localhost:3000',
                'Cookie': cookieSesion
            },
            body: JSON.stringify({})
        });

        assert.equal(logout.status, 200);

        const respuesta = await fetch(`${url}/api/auth/session`, {
            headers: {
                'Cookie': cookieSesion
            }
        });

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
