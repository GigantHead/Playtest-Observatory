"""Retrieve the published level tables. Does not download games, images or code."""
from pathlib import Path
import hashlib
import json
from fetch import DATA, read

BASE = "https://raw.githubusercontent.com/franziskabraendle/fun_learning_progress/aa12f631b53a46c7b98918717a6bbd7db8b57c54/Games/"
FILES = {"Robozzle/robozzle_data.csv":348153, "Trackmania/Trackmania.csv":8364709,
         "SuperMario/course-meta.csv":22273585,"SuperMario/courses.csv":24569113}


def checks():
    return {path:hashlib.sha256((DATA/Path(path).name).read_bytes()).hexdigest() for path in FILES}


def verify():
    assert checks()==json.loads(Path(__file__).with_name("levels_checksums.json").read_text())


if __name__=="__main__":
    DATA.mkdir(exist_ok=True)
    for path,size in FILES.items():
        file=DATA/Path(path).name
        if not file.exists():
            body=read(BASE+path, max_bytes=26000000)
            if len(body)!=size:
                raise ValueError("Unexpected size")
            file.write_bytes(body)
        print(file.name,file.stat().st_size,flush=True)
    verify()
