import React, { useEffect, useState } from 'react';
import { OpiCarAlertConfig, OpiCarAlertModal } from './OpiCarAlertModal';

type Button = { text?: string; style?: 'default'|'cancel'|'destructive'; onPress?: () => void | Promise<void> };
type Request = { title: string; message: string; buttons: Button[] };
const queue: Request[] = [];
let notify: (() => void) | undefined;
export const appAlert = {
  alert(title: string, message = '', buttons: Button[] = [{text:'Entendido'}]) {
    queue.push({title,message,buttons}); notify?.();
  },
};
export function AlertProvider({children}: {children: React.ReactNode}) {
  const [request,setRequest] = useState<Request>();
  useEffect(() => {
    notify = () => setRequest(current => current || queue.shift());
    notify();
    return () => { notify = undefined; };
  }, []);
  const finish = (action?: Button['onPress']) => {
    setRequest(queue.shift());
    Promise.resolve().then(() => action?.()).catch(() => appAlert.alert('No se pudo completar','Revisa la conexión e inténtalo nuevamente.'));
  };
  const cancel = request?.buttons.find(b=>b.style==='cancel');
  const confirm = request?.buttons.find(b=>b.style!=='cancel');
  const config: OpiCarAlertConfig = {
    visible:!!request, title:request?.title||'', message:request?.message||'',
    type:confirm?.style==='destructive' ? 'danger' : cancel ? 'confirm' : 'info',
    confirmText:confirm?.text||'Entendido', cancelText:cancel?.text,
    onConfirm:()=>finish(confirm?.onPress), onCancel:cancel ? ()=>finish(cancel.onPress) : undefined,
  };
  return <>{children}<OpiCarAlertModal {...config} onClose={()=>finish()} /></>;
}
