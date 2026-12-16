import "katex/dist/katex.min.css";
import "./styles.css";

import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { CategoryPage } from "./pages/Category";
import { EquationSolverPage } from "./pages/EquationSolver";
import { ExamPage, ExamsPage } from "./pages/Exams";
import { ExamSetPage } from "./pages/ExamSet";
import { StartPage } from "./components/FileMenu";
import { QuestionPage } from "./pages/Question";
import { SearchPage } from "./pages/Search";
import { SimPage } from "./pages/Sim";
import { SolverPage, SolversPage } from "./pages/Solver";
import { TopicPage } from "./pages/Topic";
import { ToolsPage } from "./pages/Tools";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<StartPage />} />
          <Route path="/emne/:id" element={<TopicPage />} />
          <Route path="/emne/:id/:formula" element={<TopicPage />} />
          <Route path="/emne/:id/opgave/:exercise" element={<TopicPage />} />
          <Route path="/saet/:id" element={<ExamSetPage />} />
          <Route path="/vaerktoejer" element={<ToolsPage />} />
          <Route path="/vaerktoejer/:topic" element={<ToolsPage />} />
          <Route path="/vaerktoejer/:topic/:tool" element={<ToolsPage />} />
          <Route path="/category/:id" element={<CategoryPage />} />
          <Route path="/solvers" element={<SolversPage />} />
          <Route path="/solver/:id" element={<SolverPage />} />
          <Route path="/sim/:id" element={<SimPage />} />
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
