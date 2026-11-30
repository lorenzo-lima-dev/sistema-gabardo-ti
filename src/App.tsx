import { HeaderProvider } from './contextos/Header';
import { AutenticacaoProvider } from './contextos/Autenticacao';
import CabecalhoPublico from './componentes/CabecalhoPublico';

import Login from "@/pages/Login";
import Principal from "@/pages/Painel";
import LoggedRoute from "@/pages/LoggedRoutes";
import DocumentacaoDados from "@/pages/DocumentacaoDados";

import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { BackendProvider } from './contextos/Backend';

function App() {
  return (
    <BackendProvider>
      <BrowserRouter>
        <AutenticacaoProvider>
          <HeaderProvider>
            <Routes>
              <Route path="/" element={<><CabecalhoPublico /><Login /></>} />
              <Route element={<LoggedRoute />}>
                <Route path="/painel" element={<Principal />} />
                <Route path="/dados" element={<DocumentacaoDados />} />
              </Route>
            </Routes>
          </HeaderProvider>
        </AutenticacaoProvider>
      </BrowserRouter>
    </BackendProvider>
  )
}

export default App
