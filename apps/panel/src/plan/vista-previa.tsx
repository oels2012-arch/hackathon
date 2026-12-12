/** Vista previa del paywall (solo desarrollo y capturas). ?escena=planes|pago|listo&recomendado=pro|pro_recepcionista */
import '../estilo/tokens.css';
import '../estilo/panel.css';
import { abrirPaywall } from '.';
import type { Escena } from './Paywall';
import type { Compra } from './api';

const q = new URLSearchParams(location.search);
const escena = (q.get('escena') ?? 'planes') as Escena;
const recomendado = (q.get('recomendado') ?? 'pro') as Compra;

const boton = document.createElement('button');
boton.textContent = 'Abrir paywall';
boton.style.margin = '2rem';
boton.onclick = () => void abrirPaywall('Analizar tus ventas con IA', { recomendado });
document.getElementById('raiz')!.appendChild(boton);

void abrirPaywall('Analizar tus ventas con IA', { recomendado, escena });
