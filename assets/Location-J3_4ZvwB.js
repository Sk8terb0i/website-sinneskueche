import{r as m,j as t}from"./vendor-Czp4AeeX.js";import{H as x,C as g}from"./index-3WqVgfJD.js";import{y as h,I as u,f,N as b}from"./vendor-icons-B-XevedG.js";import"./vendor-firebase-CukHgvbN.js";import"./vendor-animation-JY7i9S8A.js";const y="/assets/building-WnaXdatM.png",w="/assets/door-DbfcYgBk.png",o={buildingWidth:"85vw",doorWidth:"45%",doorRight:"1%",doorVerticalShift:"0px"},a=n=>`/planets/${n}`;function N({currentLang:n,setCurrentLang:r}){const[s,l]=m.useState(!1),p=[a("icon_sign.png"),a("icon_pin.png")],c={desktop:{topIcon:{top:"-35px",left:"-70px"},bottomIcon:{top:"40px",left:"170px"},titleSize:"4.5rem"},mobile:{topIcon:{top:"-20px",left:"-70px"},bottomIcon:{top:"15px",left:"calc(100% - 35px)"},titleSize:"2.8rem"}},i={en:{title:"Location",welcome:"How to find our studio",address:"Sägestrasse 11, 8952 Schlieren",entrance:"Rear entrance (blue door)",accessibility:"Top floor (not wheelchair accessible)",getDirections:"Get Directions",description:"When you arrive at the building, walk around it to the back and enter the blue door. The Sinnesküche is located on the top floor and is therefore unfortunately not wheelchair accessible."},de:{title:"Standort",welcome:"So findest du zu unserem Studio",address:"Sägestrasse 11, 8952 Schlieren",entrance:"Hintereingang (blaue Tür)",accessibility:"Dachgeschoss (nicht rollstuhlgängig)",getDirections:"Route planen",description:"Wenn du am Gebäude ankommst, laufe bitte einmal hinten herum und benutze die blaue Tür als Eingang. Die Sinnesküche ist im Dachgeschoss und deshalb leider nicht rollstuhlgängig."}}[n],d=()=>{window.open("https://maps.google.com/maps?q=Sägestrasse+11,+8952+Schlieren&t=&z=15&ie=UTF8&iwloc=&output=embed","_blank")},e={main:{maxWidth:"1100px",margin:"0 auto",padding:"160px 20px 80px 20px",display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",position:"relative"},welcomeText:{fontSize:"0.9rem",fontStyle:"italic",letterSpacing:"0.15em",color:"#1c0700",opacity:.6,marginBottom:"12px",fontWeight:"500"},infoGrid:{display:"flex",justifyContent:"center",alignItems:"center",gap:"12px",marginTop:"10px",marginBottom:"40px",flexWrap:"wrap"},infoItem:{display:"flex",alignItems:"center",gap:"10px",padding:"10px 24px",background:"#caaff31e",borderRadius:"100px",color:"#1c0700",whiteSpace:"nowrap"},infoLabel:{fontSize:"0.85rem",lineHeight:"1.4",fontWeight:"500"},locationCard:{width:"100%",maxWidth:"900px",backgroundColor:"#fdf8e1",borderRadius:"32px",padding:"2rem",border:"1px solid rgba(153, 96, 168, 0.15)",boxShadow:"0 20px 40px rgba(0,0,0,0.03)",display:"flex",flexDirection:"column",marginBottom:"60px"},cardToolbar:{display:"flex",justifyContent:"flex-end",width:"100%",marginBottom:"1.2rem"},mapWrapper:{width:"100%",height:"400px",borderRadius:"20px",border:"1px solid rgba(28, 7, 0, 0.08)",overflow:"hidden",backgroundColor:"rgba(202, 175, 243, 0.08)"},btnRoute:{display:"flex",alignItems:"center",gap:"8px",padding:"12px 24px",backgroundColor:"#caaff3",color:"#1c0700",border:"none",borderRadius:"100px",fontSize:"0.95rem",fontWeight:"bold",cursor:"pointer",transition:"transform 0.2s, opacity 0.2s"},visualGroup:{display:"flex",flexDirection:"column",alignItems:"center",width:"100%"},imageSection:{display:"flex",justifyContent:"center",alignItems:"center",gap:"30px",width:"100%",position:"relative"},image:{height:"400px",width:"auto",display:"block",objectFit:"contain",borderRadius:"0px",boxShadow:"0 10px 30px rgba(28, 7, 0, 0.05)"},instructionText:{fontSize:"1.05rem",lineHeight:"1.6",color:"#1c0700",margin:"20px 0 0 0",padding:"15px 0px",maxWidth:"700px",fontStyle:"italic",opacity:.8}};return t.jsxs("div",{className:"course-container",children:[t.jsx(x,{currentLang:n,setCurrentLang:r,isMenuOpen:s,onMenuToggle:l}),t.jsx("style",{children:`
          @media (max-width: 768px) {
            .location-card {
                padding: 1.5rem !important;
                border-radius: 24px !important;
                width: 95% !important;
                display: flex !important;
                flex-direction: column !important;
            }
            .card-toolbar {
                order: 2 !important; /* Forces button below the map on mobile */
                margin-bottom: 0px !important;
                margin-top: 15px !important;
            }
            .map-container {
                order: 1 !important; /* Keeps map on top */
                height: 300px !important;
            }
            .btn-route {
                width: 100% !important;
                justify-content: center !important;
                padding: 14px 24px !important;
            }

            .location-image-section { 
              display: flex !important;
              justify-content: center;
              align-items: center; 
              width: 100% !important;
              height: 280px !important;
              margin: 0 auto !important;
              position: relative;
            }
            .img-left {
              width: ${o.buildingWidth} !important;
              height: auto !important;
              position: relative !important;
              z-index: 1;
            }
            .img-right {
              width: ${o.doorWidth} !important;
              height: auto !important;
              position: absolute !important;
              right: ${o.doorRight} !important;
              margin-top: ${o.doorVerticalShift} !important;
              z-index: 2;
              box-shadow: -10px 10px 30px rgba(0,0,0,0.15) !important;
            }
            .instruction-text {
                width: ${o.buildingWidth} !important;
                max-width: ${o.buildingWidth} !important;
                font-size: 0.95rem !important;
                padding: 15px 0px !important;
                margin-top: 15px !important;
                box-sizing: border-box;
            }
            .info-grid {
              flex-direction: column !important;
              gap: 8px !important;
              width: 100%;
            }
          }
          .google-map-iframe {
            filter: grayscale(0.2) contrast(1.1) brightness(0.95);
            width: 100%;
            height: 100%;
            border: 0;
          }
          .btn-route:hover {
            transform: translateY(-2px);
            opacity: 0.9;
          }
        `}),t.jsxs("main",{style:e.main,children:[t.jsx("div",{className:"course-title-wrapper",children:t.jsx(g,{title:i.title,config:c,icons:p})}),t.jsx("p",{style:e.welcomeText,children:i.welcome}),t.jsxs("div",{className:"info-grid",style:e.infoGrid,children:[t.jsxs("div",{className:"info-item",style:e.infoItem,children:[t.jsx("div",{style:{display:"flex",opacity:.7},children:t.jsx(h,{size:18})}),t.jsx("span",{style:e.infoLabel,children:i.address})]}),t.jsxs("div",{className:"info-item",style:e.infoItem,children:[t.jsx("div",{style:{display:"flex",opacity:.7},children:t.jsx(u,{size:18})}),t.jsx("span",{style:e.infoLabel,children:i.entrance})]}),t.jsxs("div",{className:"info-item",style:e.infoItem,children:[t.jsx("div",{style:{display:"flex",opacity:.7},children:t.jsx(f,{size:18})}),t.jsx("span",{style:e.infoLabel,children:i.accessibility})]})]}),t.jsxs("div",{className:"location-card",style:e.locationCard,children:[t.jsx("div",{className:"card-toolbar",style:e.cardToolbar,children:t.jsxs("button",{className:"btn-route",style:e.btnRoute,onClick:d,children:[t.jsx(b,{size:18}),i.getDirections]})}),t.jsx("div",{className:"map-container",style:e.mapWrapper,children:t.jsx("iframe",{title:"Studio Map",className:"google-map-iframe",src:"https://maps.google.com/maps?q=Sägestrasse+11,+8952+Schlieren&t=&z=15&ie=UTF8&iwloc=&output=embed",allowFullScreen:"",loading:"lazy",referrerPolicy:"no-referrer-when-downgrade"})})]}),t.jsxs("div",{style:e.visualGroup,children:[t.jsxs("div",{className:"location-image-section",style:e.imageSection,children:[t.jsx("img",{src:y,alt:"Building Exterior",className:"location-img img-left",style:e.image}),t.jsx("img",{src:w,alt:"Blue Entrance Door",className:"location-img img-right",style:e.image})]}),t.jsx("p",{className:"instruction-text",style:e.instructionText,children:i.description})]})]})]})}export{N as default};
