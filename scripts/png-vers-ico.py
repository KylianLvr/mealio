"""Fabrique une icône Windows (.ico) à partir d'une image PNG carrée.
Les .ico modernes acceptent des images PNG telles quelles : on en met plusieurs tailles.
Usage : python3 png-vers-ico.py icone.png icone.ico   (sips, outil du Mac, fait les réductions)
"""
import os
import struct
import subprocess
import sys
import tempfile

source, sortie = sys.argv[1], sys.argv[2]
tailles = [16, 32, 48, 64, 128, 256]
images = []
with tempfile.TemporaryDirectory() as dossier:
    for taille in tailles:
        chemin = os.path.join(dossier, f"{taille}.png")
        subprocess.run(["sips", "-z", str(taille), str(taille), source, "--out", chemin], check=True, capture_output=True)
        images.append(open(chemin, "rb").read())

entete = struct.pack("<HHH", 0, 1, len(images))
position = 6 + 16 * len(images)
repertoire = b""
for taille, donnees in zip(tailles, images):
    cote = 0 if taille == 256 else taille
    repertoire += struct.pack("<BBBBHHII", cote, cote, 0, 0, 1, 32, len(donnees), position)
    position += len(donnees)
open(sortie, "wb").write(entete + repertoire + b"".join(images))
