"""Autorización, configuración y revocación de sesiones."""
import bcrypt
from urllib.parse import urlsplit


def origen_permitido(recibido, configurado, produccion=False):
    """Compara esquema, nombre y puerto; admite alias locales solo en desarrollo."""
    def descomponer(valor, es_configuracion=False):
        if not isinstance(valor, str) or not valor or valor == 'null':
            return None
        try:
            partes = urlsplit(valor)
            if (partes.scheme not in ('http', 'https') or not partes.hostname
                    or partes.username is not None or partes.password is not None
                    or partes.query or partes.fragment
                    or partes.path not in (('', '/') if es_configuracion else ('',))):
                return None
            puerto = partes.port or (443 if partes.scheme == 'https' else 80)
            return partes.scheme, partes.hostname.lower(), puerto
        except ValueError:
            return None
    esperado = descomponer(configurado, es_configuracion=True)
    actual = descomponer(recibido)
    if esperado is None or actual is None:
        return False
    if actual == esperado:
        return True
    locales = {'localhost', '127.0.0.1', '::1'}
    return (not produccion and esperado[1] in locales and actual[1] in locales
            and actual[0] == esperado[0] and actual[2] == esperado[2])


def validar_secreto(secreto):
    if not isinstance(secreto, str) or len(secreto) < 32 or secreto.startswith('REEMPLAZAR'):
        raise ValueError('Configura JWT_SECRET con un valor aleatorio de al menos 32 caracteres.')


def puede(usuario, accion, todos=False):
    return any(p.get('modulo') == 'pacientes' and p.get('accion') == accion
               and (not todos or p.get('alcance') == 'todos')
               for p in usuario.get('permisos', []))


def revocar_sesion(sesiones_revocadas, sesion, ahora):
    for identificador, expiracion in list(sesiones_revocadas.items()):
        if expiracion <= ahora:
            del sesiones_revocadas[identificador]
    sesiones_revocadas[sesion['jti']] = sesion['exp']


def generar_hash(valor, costo=12):
    return bcrypt.hashpw(valor.encode('utf-8'), bcrypt.gensalt(costo)).decode('ascii')


def comparar_hash(valor, hash_guardado):
    # La comparación utiliza hasta 72 bytes; el registro rechaza contraseñas que exceden ese tamaño.
    return bcrypt.checkpw(valor.encode('utf-8')[:72], hash_guardado.encode('ascii'))
