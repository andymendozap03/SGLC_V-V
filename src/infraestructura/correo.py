"""Envío SMTP configurable; no registra códigos ni contraseñas."""
import os
import smtplib
import ssl
from email.message import EmailMessage


class CorreoSMTP:
    @property
    def configurado(self):
        return bool(os.getenv('SMTP_HOST') and os.getenv('SMTP_FROM'))

    def enviar_codigo(self, destinatario, codigo):
        if not self.configurado:
            raise RuntimeError('El correo de recuperación aún no está configurado.')
        mensaje = EmailMessage()
        mensaje['From'] = os.environ['SMTP_FROM']
        mensaje['To'] = destinatario
        mensaje['Subject'] = 'SGLC · Código para recuperar tu contraseña'
        mensaje.set_content(f'Tu código de recuperación es: {codigo}\n\nCaduca en 10 minutos y solo puede utilizarse una vez. Si no solicitaste el cambio, ignora este correo. No compartas el código.')
        modo = os.getenv('SMTP_SECURITY', 'starttls').lower()
        if modo not in ('ssl', 'starttls'):
            raise RuntimeError('Configura SMTP_SECURITY como ssl o starttls.')
        puerto = int(os.getenv('SMTP_PORT', '465' if modo == 'ssl' else '587'))
        contexto = ssl.create_default_context()
        cliente = smtplib.SMTP_SSL(os.environ['SMTP_HOST'], puerto, timeout=15, context=contexto) if modo == 'ssl' else smtplib.SMTP(os.environ['SMTP_HOST'], puerto, timeout=15)
        with cliente as servidor:
            if modo == 'starttls':
                servidor.starttls(context=contexto)
            if os.getenv('SMTP_USER'):
                servidor.login(os.environ['SMTP_USER'], os.environ['SMTP_PASSWORD'])
            servidor.send_message(mensaje)
