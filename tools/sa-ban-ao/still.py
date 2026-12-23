import re,sys
s=open('edit.py').read()
s=s.replace("            t=a+j/24*SP[i]; want=round(t*24)","            t=a+j/24*SP[i]; want=round(t*24)\n            ends=[x[0] for x in LL[1:]]+[b]; mids=[round(((max(x[0],a)+e)/2-a)/SP[i]*24) for x,e in zip(LL,ends)]\n            if j not in mids: continue")
s=re.sub(r"P\.stdin\.write\((.*)\)\n",r"cv2.imwrite(f's/st_{i:02d}_{j:03d}.png',cv2.resize(\1,(300,533),interpolation=cv2.INTER_AREA))\n",s,1)
s=s.replace("f'p{tag}.mp4'","f'/dev/null'").replace("'-c:v','libx264'","'-f','null','-c:v','libx264'")
open('still_run.py','w').write(s)
