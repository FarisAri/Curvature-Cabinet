#!/bin/sh
# Turns the clips in media/ into the README's GIFs, the highlight reel and the full tour. Needs ffmpeg.
set -e
cd "$(dirname "$0")/../media"
ff="ffmpeg -y -loglevel error"
gif="split[a][b];[a]palettegen=max_colors=200:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle"

for c in curvature geodesics transport gauss curves models; do
  $ff -i $c.mp4 -vf "fps=10,scale=760:-1:flags=lanczos,$gif" $c.gif
done

# Highlights: one moment from each clip, cropped to the model.
cut() { echo "[$1:v]trim=$2:$3,setpts=(PTS-STARTPTS)/$4,crop=908:612:0:60[v$1]"; }
$ff -i curvature.mp4 -i geodesics.mp4 -i transport.mp4 -i gauss.mp4 -i curves.mp4 -i models.mp4 -filter_complex \
  "$(cut 0 5.9 9.3 1.3);$(cut 1 0.3 4.2 1.3);$(cut 2 0.2 6.1 2.2);$(cut 3 0.1 4 1.3);$(cut 4 5.6 8.4 1.2);$(cut 5 2.7 4.7 1);[v0][v1][v2][v3][v4][v5]concat=n=6:v=1,fps=12,scale=760:-1:flags=lanczos,$gif" hero.gif

# The full tour, with half-second crossfades.
d() { ffprobe -v error -show_entries format=duration -of csv=p=0 $1.mp4; }
set -- curvature geodesics transport gauss curves models
in=""; f=""; prev="[0:v]"; t=0; i=0
for c in "$@"; do
  in="$in -i $c.mp4"
  if [ $i -gt 0 ]; then o=$(echo "$t - 0.5" | bc -l); f="$f$prev[$i:v]xfade=transition=fade:duration=0.5:offset=$o[x$i];"; prev="[x$i]"; t=$o; fi
  t=$(echo "$t + $(d $c)" | bc -l); i=$((i+1))
done
$ff $in -filter_complex "${f%;}" -map "$prev" -c:v libx264 -b:v 400k -maxrate 900k -bufsize 1800k -pix_fmt yuv420p -movflags +faststart tour.mp4 # GitHub plays videos under about 5 MB
ls -lh
