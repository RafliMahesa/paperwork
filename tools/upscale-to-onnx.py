# turn the official weights into ONNX (x4 network: 33 conv + PReLU, pixel shuffle, plus nearest-upsampled input)
import zipfile,pickle,numpy as np,onnx,io
from onnx import helper as H,numpy_helper as N,TensorProto as T
z=zipfile.ZipFile('sr.pth'); 
class U(pickle.Unpickler):
    def find_class(s,m,n):
        if (m,n)==('collections','OrderedDict'): import collections; return collections.OrderedDict
        if (m,n)==('torch._utils','_rebuild_tensor_v2'): return lambda st,off,size,stride,*a:(st,off,size)
        if m=='torch' and n.endswith('Storage'): return n
        raise Exception((m,n))
    def persistent_load(s,p): return np.frombuffer(z.read('archive/data/'+p[2]),dtype={'FloatStorage':'<f4','HalfStorage':'<f2'}[p[1]])
d=U(io.BytesIO(z.read('archive/data.pkl'))).load(); d=d.get('params',d.get('params_ema',d))
W={k:np.array(v[0][v[1]:v[1]+int(np.prod(v[2]))]).reshape(v[2]).astype('f4') for k,v in d.items()}
ks=sorted({int(k.split('.')[1]) for k in W}); print(len(ks),[W[k].shape for k in list(W)[:4]],W[f'body.{ks[-1]}.weight'].shape,sum(v.size for v in W.values()))
nodes=[];init=[];x='x0'
nodes.append(H.make_node('Identity',['in'],['x0']))
for i in ks:
    w=W[f'body.{i}.weight']; o=f'x{i+1}'
    if w.ndim==4: init+=[N.from_array(w,f'w{i}'),N.from_array(W[f'body.{i}.bias'],f'b{i}')]; nodes.append(H.make_node('Conv',[x,f'w{i}',f'b{i}'],[o],kernel_shape=[3,3],pads=[1,1,1,1]))
    else: init.append(N.from_array(w.reshape(-1,1,1),f'w{i}')); nodes.append(H.make_node('PRelu',[x,f'w{i}'],[o]))
    x=o
nodes.append(H.make_node('DepthToSpace',[x],['ps'],blocksize=4,mode='CRD'))
init.append(N.from_array(np.array([1,1,4,4],'f4'),'sc')); nodes.append(H.make_node('Resize',['in','','sc'],['base'],mode='nearest',nearest_mode='floor',coordinate_transformation_mode='asymmetric')); nodes.append(H.make_node('Add',['ps','base'],['out']))
g=H.make_graph(nodes,'sr',[H.make_tensor_value_info('in',T.FLOAT,[1,3,'h','w'])],[H.make_tensor_value_info('out',T.FLOAT,[1,3,'H','W'])],init)
m=H.make_model(g,opset_imports=[H.make_opsetid('',17)],ir_version=9); onnx.checker.check_model(m); onnx.save(m,'sr.onnx')
