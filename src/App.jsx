import React from "react";
import classes from "./App.module.css";
import { useState } from "react";

import { InspectionForm } from './pages/InspectionForm.jsx'
import { Browse } from "./pages/Browse.jsx";
import { Insert } from "./pages/Insert.jsx";
import { Navigation } from "./Navigation.jsx";
import {Planner} from "./pages/Planner.jsx";
import {ResourceCount} from "./pages/ResourceCount.jsx";
import {Analytics} from "./pages/Analytics.jsx";
import Test from "./pages/Test.jsx";

//Main app component (routing, layout)

function MyApp() {
  const [activePage, setActivePage] = useState("Browse");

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
        {activePage === "Browse" && <Browse />}
        {activePage === "Data Collaction" && <InspectionForm />}
        {activePage === "Planner" && <Planner />}
        {activePage === "Insert" && <Insert />}
        {activePage === "Test" && <Test />}
        {activePage === "ResourceCount" && <ResourceCount />}
        {activePage === "Analytics" && <Analytics />}
      </div>
    </div>
  );
}

export default MyApp;
