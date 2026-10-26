import "katex/dist/katex.min.css";
import "./styles.css";

import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { CategoryPage } from "./pages/Category";
import { EquationSolverPage } from "./pages/EquationSolver";
import { ExamPage, ExamsPage } from "./pages/Exams";
import { Home } from "./pages/Home";
import { QuestionPage } from "./pages/Question";
import { SearchPage } from "./pages/Search";
import { SolverPage, SolversPage } from "./pages/Solver";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/category/:id" element={<CategoryPage />} />
          <Route path="/solvers" element={<SolversPage />} />
          <Route path="/solver/:id" element={<SolverPage />} />
          <Route path="/equations" element={<EquationSolverPage />} />
          <Route path="/exams" element={<ExamsPage />} />
          <Route path="/exams/:id" element={<ExamPage />} />
          <Route path="/exams/:id/:n" element={<QuestionPage />} />
          <Route path="/search" element={<SearchPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
);
