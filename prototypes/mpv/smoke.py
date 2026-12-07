"""Valida libmpv headless com a amostra sintética. Requer Python 3."""
import ctypes as c
from pathlib import Path
import sys
import time


def bind(library, name, result, *arguments):
    function = getattr(library, f"mpv_{name}")
    function.restype = result
    function.argtypes = arguments
    return function


def smoke(library_path, media_path):
    library = c.CDLL(str(library_path))
    handle = c.c_void_p
    string = c.c_char_p
    create = bind(library, "create", handle)
    initialize = bind(library, "initialize", c.c_int, handle)
    set_option = bind(library, "set_option_string", c.c_int, handle, string, string)
    command = bind(library, "command", c.c_int, handle, c.POINTER(string))
    get_property = bind(library, "get_property_string", handle, handle, string)
    free = bind(library, "free", None, handle)
    destroy = bind(library, "terminate_destroy", None, handle)

    def check(result, operation):
        if result < 0:
            raise RuntimeError(f"{operation}: erro libmpv {result}")

    def property_value(name):
        pointer = get_property(player, name)
        if not pointer:
            return None
        try:
            return c.string_at(pointer).decode()
        finally:
            free(pointer)

    player = create()
    if not player:
        raise RuntimeError("Falha ao criar instância da libmpv")

    try:
        options = {
            b"config": b"no",
            b"load-scripts": b"no",
            b"audio-file-auto": b"no",
            b"sub-auto": b"no",
            b"ytdl": b"no",
            b"vo": b"null",
            b"audio": b"no",
            b"start": b"1",
            b"ab-loop-a": b"1",
            b"ab-loop-b": b"2.5",
            b"ab-loop-count": b"inf",
        }
        for name, value in options.items():
            check(set_option(player, name, value), name.decode())
        check(initialize(player), "initialize")
        args = (string * 3)(b"loadfile", str(media_path).encode(), None)
        check(command(player, args), "loadfile")

        previous = None
        wraps = 0
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            raw_position = property_value(b"time-pos")
            if raw_position is not None:
                position = float(raw_position)
                if previous is not None and previous > 2.25 and 0.95 <= position < 1.25:
                    wraps += 1
                if wraps == 2:
                    audio = property_value(b"aid")
                    if audio != "no":
                        raise RuntimeError(f"Estado inesperado de aid: {audio}")
                    print("libmpv: dois retornos de 2,5 s a 1 s com aid=no.")
                    return
                previous = position
            time.sleep(0.02)
        raise RuntimeError("Dois retornos de loop A-B não observados.")
    finally:
        destroy(player)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Uso: smoke.py /caminho/libmpv /caminho/amostra.mp4")
    library_path, media_path = (Path(arg).resolve(strict=True) for arg in sys.argv[1:])
    if not media_path.is_file() or media_path.suffix.lower() not in {".mp4", ".gif"}:
        sys.exit("Informe a amostra MP4 ou GIF local.")
    smoke(library_path, media_path)
