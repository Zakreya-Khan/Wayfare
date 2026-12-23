"""Optional map rebuild. Run in a staging directory containing the source extracts.
Install osmium and Shapely 2.x. See CREDITS.md for data and licenses.
Use Natural Earth GeoJSON files named as below, world.json for the 110m admin 0 countries,
and an OpenStreetMap extract as region.osm.pbf. Set cities below to the areas in
your extract. Keep personal builds and custom extracts outside the public repo.
"""
import sys,json,os,math,zlib,base64,collections

import osmium
from shapely.geometry import shape,box,mapping
from shapely import simplify
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'src'
cities=[('Paris',2.333,48.858,.05,.033)]
regions=[box(x-dx,y-dy,x+dx,y+dy) for _,x,y,dx,dy in cities]
def region(x,y):
 for i,(_,a,b,w,h) in enumerate(cities):
  if abs(y-b)<=h and abs(x-a)<=w:return i
 return -1
def load(file):return json.load(open(file+'.json'))['features']
def write(name,data):
 obj=json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
 blob=base64.b64encode(zlib.compress(obj,9)).decode()
 (out/(name+'.txt')).write_text(blob)
 print(name,len(blob),flush=True)
def flatten(seq,precision=5):
 return [round(num,precision) for p in seq for num in p[:2]]
def lines(geo):
 if geo.is_empty:return
 if geo.geom_type=='Polygon':yield geo.exterior.coords
 elif geo.geom_type=='LineString':yield geo.coords
 elif hasattr(geo,'geoms'):
  for g in geo.geoms:yield from lines(g)
def rough():
 land=[];detail=[]; roads=[]; rivers=[]; lakes=[]
 for card in load('world'):
  for line in lines(shape(card['geometry'])):land.append(flatten(line,3))
 labels=[]
 for f in load('ne_10m_populated_places_simple'):
  p=f['properties']
  if p['pop_max']>=200000:labels.append([p['name'],p['longitude'],p['latitude'],p['pop_max'],p['adm0name']])
 labels.sort(key=lambda x:-x[3])
 write('globe',[land,detail,roads,rivers,lakes,labels])
rough()
features=[[] for _ in cities]
poi=[]; seen=set()
def point(x,y,t):
 name=t.get('name')
 if not name:return
 i=region(x,y)
 if i<0:return
 k=t.get('tourism') or t.get('amenity') or t.get('historic') or t.get('place') or t.get('railway') or t.get('leisure') or t.get('aeroway') or t.get('shop')
 if k not in ('viewpoint','museum','information','attraction','hotel','hostel','guest_house','cafe','restaurant','park','station','village','town','city','suburb','bus_station','terminal','aerodrome','pharmacy','hospital','supermarket','archaeological_site','peak','ruins','monument','bank','atm','fuel','marketplace','mall','police','embassy','artwork'):return
 key=(name,round(x,3),round(y,3))
 if key in seen:return
 seen.add(key);poi.append([name,round(x,5),round(y,5),k,cities[i][0],(' '.join([t.get('addr:street',''),t.get('addr:housenumber','')])).strip()])
class Read(osmium.SimpleHandler):
 def node(self,n):
  t=n.tags
  if 'name' in t:point(n.location.lon,n.location.lat,t)
 def way(self,w):
  t=w.tags
  if len(w.nodes)<2:return
  try:x=w.nodes[0].lon;y=w.nodes[0].lat
  except:return
  i=region(x,y)
  if i<0:
   try:i=region(w.nodes[-1].lon,w.nodes[-1].lat)
   except:return
  if i<0:return
  k=t.get('highway','')
  if k in ('motorway','trunk','primary','secondary','motorway_link','trunk_link','primary_link'):cls=5
  elif k in ('tertiary','unclassified','residential','living_street','pedestrian','secondary_link'):cls=4
  elif k in ('service','steps','path','footway','track','cycleway') and (i>0 or 'name' in t):cls=3
  elif t.get('railway')=='rail':cls=6
  elif t.get('natural')=='water' or t.get('water') or t.get('waterway')=='riverbank':cls=1
  elif t.get('waterway') in ('river','canal','stream'):cls=2
  elif t.get('leisure') in ('park','garden','pitch') or t.get('landuse') in ('forest','grass','meadow'):cls=0
  else:cls=-1
  if cls<0 and not 'name' in t:return
  try:geo=[(n.lon,n.lat) for n in w.nodes]
  except:return
  if 'name' in t and w.is_closed():
   point(sum(g[0] for g in geo)/len(geo),sum(g[1] for g in geo)/len(geo),t)
  if cls<0:return
  features[i].append([cls,t.get('name','') if cls>=4 else '',flatten(geo)])
Read().apply_file('region.osm.pbf',locations=True,idx='sparse_mem_array')
for i,arr in enumerate(features):
 arr.sort(key=lambda x:x[0])
 print(cities[i][0],len(arr))
print('locations',len(poi))
write('streets',[cities,features,poi])
