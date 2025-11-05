import React from "react";
import classes from "./App.module.css";
import { useState } from "react";

import { InspectionForm } from './pages/InspectionForm/InspectionForm.jsx'
import { Home } from "./pages/Home/Home.jsx";
import { Navigation } from "./Navigation.jsx";
import {Planner} from "./pages/Planner/Planner.jsx";
import {Analytics} from "./pages/AnalyticsPage/Analytics.jsx";

//Main app component (routing, layout)

function MyApp() {
  const [activePage, setActivePage] = useState("Home");

  function activePageHandler(page) {
    setActivePage(page);
  }

  return (
    <div className={classes.container}>
      <div className={classes.left}>
        <Navigation
          activePage={activePage}
          activePageHandler={activePageHandler}
        />
      </div>
      <div className={classes.right}>
        {activePage === "Home" && <Home activePageHandler={activePageHandler} />}
        {activePage === "Inspection Form" && <InspectionForm />}
        {activePage === "Visit Planner" && <Planner />}
        {activePage === "Analytics" && <Analytics />}
      </div>
    </div>
  );
}

export default MyApp;
