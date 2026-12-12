import {HTMLAttributes,useEffect} from 'react';
import {createPortal} from 'react-dom';
let open=0,previousOverflow='';
export default function Modal(props:HTMLAttributes<HTMLDivElement>){useEffect(()=>{const previous=document.activeElement as HTMLElement|null;if(open++===0){previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';}return()=>{if(--open===0)document.body.style.overflow=previousOverflow;if(previous?.isConnected)previous.focus({preventScroll:true});}},[]);const content=<div {...props}/>;return typeof document==='undefined'?content:createPortal(content,document.body);}
