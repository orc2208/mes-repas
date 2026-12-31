#!/usr/bin/env python3
"""Relie l'appli Mes repas à l'IA locale (Ollama) de ce Mac.

Va chercher les demandes, interroge Ollama sur 127.0.0.1, renvoie la réponse.
N'ouvre aucun port, n'exécute rien de ce que l'IA répond, ne lit aucun autre fichier que sa clé.
"""
import json, os, pathlib, sys, time, urllib.error, urllib.request

ICI = pathlib.Path(__file__).resolve().parent
API = os.environ.get("MR_API", "https://gjhyohiaowwufwufyswt.supabase.co/functions/v1/ia")
OLLAMA = os.environ.get("MR_OLLAMA", "http://127.0.0.1:11434")
MODELE = os.environ.get("MR_MODELE", "qwen3.5:4b")


def poste(url, corps, entetes=None, delai=30):
    req = urllib.request.Request(url, json.dumps(corps).encode(), {"content-type": "application/json", **(entetes or {})})
    with urllib.request.urlopen(req, timeout=delai) as r:
        return json.load(r)


def demander(d):
    corps = {"model": MODELE, "messages": d["messages"], "stream": False, "think": False,
             "options": {"temperature": 0.2, "num_ctx": 8192, "num_predict": 700}}
    if d.get("format"):
        corps["format"] = d["format"]
    return poste(OLLAMA + "/api/chat", corps, delai=420)["message"]["content"]


def tour(cle):
    """Traite une demande. Renvoie True s'il y en avait une."""
    entete = {"x-cle": cle}
    d = poste(API + "/prendre", {}, entete)
    if not d.get("id"):
        return False
    try:
        rep = {"id": d["id"], "texte": demander(d)}
    except Exception as e:
        print("IA locale :", type(e).__name__, flush=True)
        rep = {"id": d["id"], "erreur": True}
    for essai in range(4):
        try:
            poste(API + "/repondre", rep, entete)
            break
        except OSError:
            time.sleep(2 ** essai)
    return True


def main():
    cle = (ICI / "cle").read_text().strip()
    attente, vu = 15, 0
    while True:
        try:
            if tour(cle):
                vu = time.time()
            # Plus réactif pendant dix minutes après une demande
            attente = 5 if time.time() - vu < 600 else 15
        except urllib.error.HTTPError as e:
            print("Serveur :", e.code, flush=True)
            attente = 900 if e.code == 401 else 60
        except (OSError, ValueError) as e:
            print("Réseau :", type(e).__name__, flush=True)
            attente = 60
        if "--une-fois" in sys.argv:
            return
        time.sleep(attente)


if __name__ == "__main__":
    main()
