"""Static, reproducible figures for the GitHub edition of the report."""
import json
from html import escape
from pathlib import Path
ROOT=Path(__file__).resolve().parent


def plot(path, title, subtitle, data, xmax, fmt, foot):
    height=138+len(data)*43
    svg=[f'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="{height}" viewBox="0 0 900 {height}" role="img">',
         f'<title>{escape(title)}</title>',
         f'<rect x="0" y="0" width="900" height="{height}" rx="12" fill="#f5f8fa"/>']
    def txt(x,y,t,size=16,color="#132f42",weight=400):
        svg.append(f'<text x="{x}" y="{y}" font-family="Arial, sans-serif" font-size="{size}" font-weight="{weight}" fill="{color}">{escape(t)}</text>')
    txt(26,35,title,23,weight=700)
    txt(26,62,subtitle,15,"#445565")
    for i,(label,value,detail) in enumerate(data):
        y=84+i*43
        txt(26,y+18,label,16,weight=600)
        svg.append(f'<rect x="258" y="{y}" width="343" height="24" fill="#dbe6ec" rx="2"/>')
        svg.append(f'<rect x="258" y="{y}" width="{343*value/xmax:.3f}" height="24" fill="#166c70"/>')
        txt(615,y+18,fmt.format(value),17,weight=700)
        txt(700,y+18,detail,15,"#435768")
    txt(26,height-22,foot,14,"#435768")
    svg.append('</svg>')
    (ROOT/path).write_text("\n".join(svg)+"\n",encoding="utf8",newline="\n")


if __name__=="__main__":
    t=json.loads((ROOT/"traits_results.json").read_text())
    labels=[("Challenge","trait_means","Score_Action"),("Solo play","style_means","Styles_Solo"),
            ("Multiplayer","style_means","Styles_Multiplayer"),("Story","trait_means","Score_Immersion")]
    s=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 388" width="900" height="388" role="img">',
       '<title>High-challenge respondents by social orientation</title>',
       '<rect width="900" height="388" rx="14" fill="#f5f8fa"/>',
       '<g font-family="Arial, sans-serif" fill="#132f42">',
       '<text x="26" y="37" font-size="23" font-weight="700">Similar appetite for challenge, different ways to play</text>',
       '<text x="26" y="64" font-size="16">Average survey responses on 0–100 scales among people in the top challenge quartile.</text>']
    for j,(key,color,legend) in enumerate([("high_less_social","#006d70","Lower social quartile"),("high_more_social","#914420","Upper social quartile")]):
        g=t[key]
        x=26+326*j
        s+=[f'<rect x="{x}" y="84" width="15" height="15" rx="2" fill="{color}"/>',
            f'<text x="{x+24}" y="97" font-size="16" fill="{color}" font-weight="600">{legend} · n = {g["n"]}</text>']
        for i,(title,section,name) in enumerate(labels):
            y=120+i*54+j*20
            if not j:
                s.append(f'<text x="26" y="{y+22}" font-weight="600" font-size="17">{title}</text>')
            val=g[section][name]
            s+=[f'<rect x="187" y="{y}" width="600" height="16" rx="2" fill="#dce6eb"/>',
                f'<rect x="187" y="{y}" width="{val*6:.3f}" height="16" rx="2" fill="{color}"/>',
                f'<text x="804" y="{y+14}" font-size="15" font-weight="600">{val:.1f}</text>']
    s+=['<text x="26" y="355" font-size="14">Study E · Tondello et al. (2019). The groups use separate social-score thresholds from the full survey.</text>',
        '<text x="26" y="375" font-size="14">They represent 45 of 84 high-challenge respondents. These are stated preferences, with no game outcomes.</text>',
        '</g></svg>']
    (ROOT/"audiences.svg").write_text("\n".join(s)+"\n",encoding="utf8",newline="\n")
    b=json.loads((ROOT/"computed.json").read_text())["board"]["after_play"]
    models=[("Training mean","mean"),("Board area","area"),("Simulated length","length"),
            ("Bounded simulation","local"),("Archived model pool","language_pool"),("Simulation + model pool","local_language")]
    plot("ratings.svg","Predicting average ratings after play","Mean absolute error in rating points, 0 to 100. Lower is better. All bars start at zero.",
         [(name,b[k]["mae"],str(b[k]["families_better"])+" of 10 families" if k!="mean" else "Baseline") for name,k in models],
         12,"{:.2f}","41 rule variants. The right column counts families where that method beat the training mean. Study A.")
    d=json.loads((ROOT/"level_results.json").read_text())
    models=[("Puzzle • like share","puzzle"),("Racing • award count","racing"),("Platformer • star rate","platform")]
    plot("levels.svg","How much does difficulty help predict player votes?",
         "Reduction in squared error from a quadratic difficulty model versus a training mean. Higher is better.",
         [(name,100*d[k]["by_level"]["quadratic"]["reduction"],f'{d[k]["n"]:,} levels') for name,k in models],
         20,"{:.3f}%","Five folds grouped by creator. Bars start at zero. Each game has a different voting system and difficulty measure. Study C.")
