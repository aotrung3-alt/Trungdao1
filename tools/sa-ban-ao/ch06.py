# CH-06 floor plan -> 2160x1320 overlay panel
import sys
from PIL import Image,ImageDraw,ImageFont
im=Image.open(sys.argv[1]).convert('RGB'); print(im.size); k=im.size[0]/1786
c=im.crop([int(v*k) for v in (175,800,1250,1706)]); h=1240; c=c.resize((round(c.size[0]*h/c.size[1]),h),Image.LANCZOS)
o=Image.new('RGB',(2160,1320),(255,255,255)); o.paste(c,(40,40)); d=ImageDraw.Draw(o)
F=lambda s,w='ExtraBold':ImageFont.truetype(f'fonts/BeVietnamPro-{w}.ttf',s)
G=(38,54,51); x=1590; X=2110
d.rectangle((x,330,X,480),fill=G); d.text(((x+X)/2,405),'CH-06',font=F(92),anchor='mm',fill=(255,205,90))
d.text(((x+X)/2,550),'2PN  |  Peak II',font=F(60,'Bold'),anchor='mm',fill=G)
for y,a,b in((670,'Tim tường','94,6 – 94,7 m²'),(840,'Thông thủy','86,1 – 86,3 m²')):
    d.text(((x+X)/2,y),a,font=F(46,'SemiBold'),anchor='mm',fill=(110,125,120)); d.text(((x+X)/2,y+66),b,font=F(62),anchor='mm',fill=G)
o.save('ch06.png')
