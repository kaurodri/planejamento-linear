"""Impede qualquer conexão para fora deste computador durante a extração."""

import sys

LOCAIS = {"127.0.0.1", "::1", "localhost"}


def _vigiar(evento: str, args: tuple) -> None:
    if evento == "socket.connect":
        endereco = args[1]
        destino = endereco[0] if isinstance(endereco, tuple) else endereco
    elif evento == "socket.getaddrinfo":
        destino = args[0]
    elif evento == "socket.sendto":
        destino = args[1][0] if isinstance(args[1], tuple) else args[1]
    else:
        return
    if destino not in LOCAIS:
        raise PermissionError("Acesso à rede bloqueado: o extrator só fala com este computador")


def bloquear_rede() -> None:
    sys.addaudithook(_vigiar)
