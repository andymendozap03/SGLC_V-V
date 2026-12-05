import test from 'node:test';
import assert from 'node:assert/strict';

import {
    errorCedula,
    errorContrasena,
    seguridadContrasena
} from '../../public/assets/validation.js';

import {
    esquemaPersona,
    esquemaDocumento,
    esquemaRegistro,
    esquemaAcceso,
    esquemaIdentificador,
    esquemaBusqueda,
    esquemaEstadoPaciente
} from '../../src/validation.js';

import {
    crearAplicacion
} from '../../src/app.js';

// ======================================================
// PU-01 - errorCedula(valor)
// ======================================================

test('PU-01-CP-01 - Cédula ecuatoriana válida', () => {
    const resultado = errorCedula('1710034065');
    assert.equal(resultado, '');
});

test('PU-01-CP-02 - Cédula con menos de 10 dígitos', () => {
    const resultado = errorCedula('171003406');

    assert.equal(
        resultado,
        'La cédula ecuatoriana debe contener exactamente 10 dígitos.'
    );
});

test('PU-01-CP-03 - Cédula con código de provincia no permitido', () => {
    const resultado = errorCedula('2500000000');

    assert.equal(
        resultado,
        'La cédula debe iniciar con un código de provincia entre 01 y 24, o 30 para el exterior.'
    );
});

// ======================================================
// PU-02 - errorContrasena(valor)
// ======================================================

test('PU-02-CP-01 - Contraseña válida', () => {
    const resultado = errorContrasena('Mi clave!2026');
    assert.equal(resultado, '');
});

test('PU-02-CP-02 - Contraseña con menos de 10 caracteres', () => {
    const resultado = errorContrasena('Clave123');

    assert.equal(
        resultado,
        'La contraseña debe tener al menos 10 caracteres.'
    );
});

test('PU-02-CP-03 - Contraseña que supera los 72 bytes', () => {
    const resultado = errorContrasena('Á'.repeat(40));

    assert.equal(
        resultado,
        'La contraseña es demasiado larga: admite hasta 72 bytes; las tildes y emojis ocupan más de uno.'
    );
});

// ======================================================
// PU-03 - seguridadContrasena(valor)
// ======================================================

test('PU-03-CP-01 - Contraseña vacía sin evaluar', () => {
    const resultado = seguridadContrasena('');

    assert.deepEqual(
        resultado,
        { nivel: 0, etiqueta: 'Sin evaluar' }
    );
});

test('PU-03-CP-02 - Contraseña que no cumple requisitos mínimos', () => {
    const resultado = seguridadContrasena('abc');

    assert.deepEqual(
        resultado,
        { nivel: 1, etiqueta: 'No cumple los requisitos' }
    );
});

test('PU-03-CP-03 - Contraseña de seguridad alta', () => {
    const resultado = seguridadContrasena('MiClaveSegura!2026');

    assert.deepEqual(
        resultado,
        { nivel: 4, etiqueta: 'Alta' }
    );
});

// ======================================================
// Datos base
// ======================================================

const personaValida = {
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
// PU-04 - esquemaPersona
// ======================================================

test('PU-04-CP-01 - Datos completos de una persona válida', () => {
    const resultado = esquemaPersona.safeParse(personaValida);

    assert.equal(resultado.success, true);
});

test('PU-04-CP-02 - Fecha de nacimiento futura', () => {
    const resultado = esquemaPersona.safeParse({
        ...personaValida,
        fechaNacimiento: '2099-01-01'
    });

    assert.equal(resultado.success, false);
});

test('PU-04-CP-03 - Correo electrónico con formato inválido', () => {
    const resultado = esquemaPersona.safeParse({
        ...personaValida,
        correo: 'correo-invalido'
    });

    assert.equal(resultado.success, false);
});

// ======================================================
// PU-05 - esquemaDocumento
// ======================================================

test('PU-05-CP-01 - Documento con cédula válida', () => {
    const resultado = esquemaDocumento.safeParse({
        tipoDocumento: 'cedula',
        numeroDocumento: '1710034065'
    });

    assert.equal(resultado.success, true);
});

test('PU-05-CP-02 - Cédula con dígito verificador inválido', () => {
    const resultado = esquemaDocumento.safeParse({
        tipoDocumento: 'cedula',
        numeroDocumento: '1710034066'
    });

    assert.equal(resultado.success, false);
});

test('PU-05-CP-03 - Pasaporte válido', () => {
    const resultado = esquemaDocumento.safeParse({
        tipoDocumento: 'pasaporte',
        numeroDocumento: 'AB-123'
    });

    assert.equal(resultado.success, true);
});

// ======================================================
// PU-06 - esquemaRegistro
// ======================================================

test('PU-06-CP-01 - Registro válido', () => {
    const resultado = esquemaRegistro.safeParse({
        ...personaValida,
        nombreUsuario: 'ana2026',
        contrasena: 'MiClaveSegura!2026',
        confirmarContrasena: 'MiClaveSegura!2026'
    });

    assert.equal(resultado.success, true);
});

test('PU-06-CP-02 - Contraseñas diferentes', () => {
    const resultado = esquemaRegistro.safeParse({
        ...personaValida,
        nombreUsuario: 'ana2026',
        contrasena: 'MiClaveSegura!2026',
        confirmarContrasena: 'OtraClaveSegura!2026'
    });

    assert.equal(resultado.success, false);
});

test('PU-06-CP-03 - Nombre de usuario inválido por espacios', () => {
    const resultado = esquemaRegistro.safeParse({
        ...personaValida,
        nombreUsuario: 'ana prueba',
        contrasena: 'MiClaveSegura!2026',
        confirmarContrasena: 'MiClaveSegura!2026'
    });

    assert.equal(resultado.success, false);
});

// ======================================================
// PU-07 - esquemaAcceso
// ======================================================

test('PU-07-CP-01 - Credenciales de acceso válidas', () => {
    const resultado = esquemaAcceso.safeParse({
        nombreUsuario: 'ana2026',
        contrasena: 'MiClaveSegura!2026'
    });

    assert.equal(resultado.success, true);
});

test('PU-07-CP-02 - Nombre de usuario vacío', () => {
    const resultado = esquemaAcceso.safeParse({
        nombreUsuario: '',
        contrasena: 'MiClaveSegura!2026'
    });

    assert.equal(resultado.success, false);
});

test('PU-07-CP-03 - Contraseña vacía', () => {
    const resultado = esquemaAcceso.safeParse({
        nombreUsuario: 'ana2026',
        contrasena: ''
    });

    assert.equal(resultado.success, false);
});

// ======================================================
// PU-08 - esquemaIdentificador
// ======================================================

test('PU-08-CP-01 - Identificador positivo válido', () => {
    const resultado = esquemaIdentificador.safeParse('15');

    assert.equal(resultado.success, true);
});

test('PU-08-CP-02 - Identificador igual a cero', () => {
    const resultado = esquemaIdentificador.safeParse('0');

    assert.equal(resultado.success, false);
});

test('PU-08-CP-03 - Identificador negativo', () => {
    const resultado = esquemaIdentificador.safeParse('-5');

    assert.equal(resultado.success, false);
});

// ======================================================
// PU-09 - esquemaBusqueda
// ======================================================

test('PU-09-CP-01 - Búsqueda válida con valores explícitos', () => {
    const resultado = esquemaBusqueda.safeParse({
        q: 'Ana',
        page: '2',
        estado: 'activos'
    });

    assert.equal(resultado.success, true);

    if (resultado.success) {
        assert.equal(resultado.data.q, 'Ana');
        assert.equal(resultado.data.page, 2);
        assert.equal(resultado.data.estado, 'activos');
    }
});

test('PU-09-CP-02 - Página menor al mínimo permitido', () => {
    const resultado = esquemaBusqueda.safeParse({
        q: 'Ana',
        page: '0',
        estado: 'todos'
    });

    assert.equal(resultado.success, false);
});

test('PU-09-CP-03 - Estado de búsqueda no permitido', () => {
    const resultado = esquemaBusqueda.safeParse({
        q: 'Ana',
        page: '1',
        estado: 'eliminados'
    });

    assert.equal(resultado.success, false);
});

// ======================================================
// PU-10 - esquemaEstadoPaciente
// ======================================================

test('PU-10-CP-01 - Estado activo válido', () => {
    const resultado = esquemaEstadoPaciente.safeParse({
        activo: true
    });

    assert.equal(resultado.success, true);
});

test('PU-10-CP-02 - Estado inactivo válido', () => {
    const resultado = esquemaEstadoPaciente.safeParse({
        activo: false
    });

    assert.equal(resultado.success, true);
});

test('PU-10-CP-03 - Estado con valor no booleano', () => {
    const resultado = esquemaEstadoPaciente.safeParse({
        activo: 'si'
    });

    assert.equal(resultado.success, false);
});

// ======================================================
// PU-11 - crearAplicacion()
// ======================================================

test('PU-11-CP-01 - Se crea la aplicación con un secreto válido', () => {
    const conexionesSimuladas = {
        query: async () => ({
            rows: []
        })
    };

    const aplicacion = crearAplicacion({
        conexiones: conexionesSimuladas,
        secreto: 'clave-super-segura-para-pruebas-2026-abcdef',
        limitarIntentos: false
    });

    assert.equal(typeof aplicacion, 'function');
});

test('PU-11-CP-02 - Se rechaza un secreto menor de 32 caracteres', () => {
    assert.throws(
        () => crearAplicacion({
            conexiones: {},
            secreto: 'clave-corta',
            limitarIntentos: false
        }),
        {
            message: 'Configura JWT_SECRET con un valor aleatorio de al menos 32 caracteres.'
        }
    );
});

test('PU-11-CP-03 - Se rechaza el secreto predeterminado REEMPLAZAR', () => {
    assert.throws(
        () => crearAplicacion({
            conexiones: {},
            secreto: 'REEMPLAZAR_ESTA_CLAVE_POR_UNA_SEGURA_123456789',
            limitarIntentos: false
        }),
        {
            message: 'Configura JWT_SECRET con un valor aleatorio de al menos 32 caracteres.'
        }
    );
});
