# detect photo / illustration regions on a scanned page.
# usage: detect.py <pdf> <page> [debug.png]  -> prints JSON list of [x0,y0,x1,y1,score] in fraction coords
import sys, json, subprocess, os, tempfile
import cv2, numpy as np
pdf, page = sys.argv[1], int(sys.argv[2])
tmp = tempfile.mkdtemp()
subprocess.run(['pdftoppm','-r','60','-f',str(page),'-l',str(page),'-png',pdf,tmp+'/p'],check=True)
f = [x for x in os.listdir(tmp)][0]
im = cv2.imread(tmp+'/'+f); H,W = im.shape[:2]
hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
gray = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
# local texture: photos have continuous tone; text is sparse strokes on paper
blur = cv2.GaussianBlur(gray,(0,0),3)
dark = (255-blur).astype(np.float32)
# paper estimate = page median
paper = np.median(gray)
tone = cv2.blur((np.abs(gray.astype(np.float32)-paper)>28).astype(np.float32),(9,9))
mask = (tone>0.55).astype(np.uint8)*255
mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((7,7),np.uint8))
mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((5,5),np.uint8))
n, lab, stats, _ = cv2.connectedComponentsWithStats(mask)
out=[]
for i in range(1,n):
    x,y,w,h,a = stats[i]
    if w*h < 0.012*W*H or w<0.12*W or h<0.07*H: continue
    fill = a/(w*h)
    if fill < 0.45: continue
    out.append([round(x/W,4),round(y/H,4),round((x+w)/W,4),round((y+h)/H,4),round(fill,2)])
print(json.dumps(out))
if len(sys.argv)>3:
    for b in out:
        cv2.rectangle(im,(int(b[0]*W),int(b[1]*H)),(int(b[2]*W),int(b[3]*H)),(0,0,255),2)
    cv2.imwrite(sys.argv[3],im)
