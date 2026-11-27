import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { SessionProvider } from "../contexts/SessionContext";
import Footer from "../footer/Footer";
import NavBarCorporate from "../navbar/NavBarCorporate";
import PoliticaCookiesCorporate from "../PoliticasGenerales/PoliticaCookies";
import Contact from "../contact/Contact";
import Home from "../home/Home";
/* import Error from "../processMessages/Error"; */
import PrivateRoute from "./PrivateRoute";
import Error404 from "../processMessages/Error404";
/* import ProcessOk from "../processMessages/ProcessOk"; */
import CompanyInfo from "../company/CompanyInfo";
import Products from "../products/Products";
import Cookies from "../cookies/Cookies";
import Lab from "../lab/Lab";
/* import Loader from "../loader/Loader"; */
import AdminDashboard from "../admin/AdminDashboard";
import PoliticaPrivacidad from "../PoliticasGenerales/PoliticasPrivacidad";
import UserDashboard from "../user/UserDashboard";
import TerminosCondiciones from "../PoliticasGenerales/TerminosCondiciones";
import SuperAdminDashboard from "../superAdmin/SuperAdminDashboard";
/* import MaintenanceGate from "../maintenance/MaintenanceGate"; */

const AppRouter = () => {
    return (
        <Router>
            {/* <MaintenanceGate> */}
            <SessionProvider>
                <Cookies />
                <NavBarCorporate />
                <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/lab" element={<Lab />} />
                    <Route path="/products" element={<Products />} />
                    <Route path="/Company" element={<CompanyInfo />} />
                    <Route path="/contact" element={<Contact />} />
                    <Route path="/policy-cookies" element={<PoliticaCookiesCorporate />} />
                    <Route path="/policy-privacy" element={<PoliticaPrivacidad />} />
                    <Route path="/policy-terms" element={<TerminosCondiciones />} />
                    <Route path="/*" element={<Error404 />} />
                    {/* <Route path="/loader" element={<Loader />} />
                    <Route path="/error" element={<Error errorMessage="Error 404: Página no encontrada" />} />
                    <Route path="/ok" element={<ProcessOk processMessage="Proceso completado con éxito" />} /> */}
                    {/* Tiene Acceso solo el admin con la prop pasada */}
                    <Route path="/admin" element={<PrivateRoute adminOnly={true}><AdminDashboard /></PrivateRoute>} />
                    <Route path="/superadmin" element={<PrivateRoute role="superadmin"><SuperAdminDashboard /></PrivateRoute>} />
                    <Route path="/dashboard" element={<PrivateRoute role="cliente"><UserDashboard /></PrivateRoute>} />
                </Routes>
                <Footer />
            </SessionProvider>
            {/* </MaintenanceGate> */}
        </Router>
    );  
}

export default AppRouter;   

