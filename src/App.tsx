import "./App.css";
import { Route, Routes } from "react-router-dom";
import Builder from "./components/TestBuilder"
import MainModeller from "./components/mainModeler";
import MainBuilder from "./components/mainBuilder";
import Index from "./pages/Index";

function App() {
    return (
        <div className="App p-10">
            <Routes>
                <Route path="/" element={<Index />}></Route>
                <Route path="/builder" element={<Index />}></Route>
            </Routes>
        </div>
    );
}

export default App;
