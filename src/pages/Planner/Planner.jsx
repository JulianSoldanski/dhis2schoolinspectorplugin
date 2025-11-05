import React, { useState, useEffect } from "react"
import {
  Box,
  Card,
  NoticeBox,
  SingleSelectField,
  SingleSelectOption,
  Divider,
} from "@dhis2/ui"
import { useDataQuery, useDataMutation } from "@dhis2/app-runtime"
import { ClusterTable } from "../../components/school/ClusterTable"
import { SchoolDetails } from "../../components/school/SchoolDetails"
import { LoadingErrorWrapper } from "../../components/common/LoadingErrorWrapper"
import { plannerQuery, scheduleVisitMutation, INSPECTION_PROGRAM_UID, INSPECTION_STAGE_UID, PERFORMANCE_ELEMENT_UID, REGION1_UID } from "../../api/queries"
import "./Planner.css"

export function Planner() {
  const { loading, error, data } = useDataQuery(plannerQuery)
 
    // === Mutation hook for scheduling visits ===
  const [scheduleVisit, { loading: scheduling, error: scheduleError }] =
  useDataMutation(scheduleVisitMutation)
 
  const [clusters, setClusters] = useState([])
  const [selectedCluster, setSelectedCluster] = useState("")
  const [selectedSchool, setSelectedSchool] = useState(null)
 
  // === Build cluster list (level 3) ===
  useEffect(() => {
    if (!data?.region1) return
    const region = data.region1
    const clusterList = []
 
    region.children?.forEach((district) => {
      district.children
        ?.filter((child) =>
          child.name.toLowerCase().includes("cluster")
        )
        .forEach((cluster) => {
          clusterList.push({
            id: cluster.id,
            name: cluster.name,
            parentDistrict: district.name,
            parentRegion: region.name,
            schools: cluster.children || [],
          })
        })
    })
 
    setClusters(clusterList)
    if (!selectedCluster && clusterList.length > 0) {
      setSelectedCluster(clusterList[0].id)
    }
  }, [data])

  // === Extract events array safely ===
  const events = Array.isArray(data?.events?.events)
  ? data.events.events
  : Array.isArray(data?.events?.instances)
  ? data.events.instances
  : Array.isArray(data?.events)
  ? data.events
  : []
 
  // === Helper: get last inspection for a school ===
  const getLastInspection = (schoolId, clusterId) => {
    const schoolEvents = events.filter(
      (e) => e.orgUnit === schoolId || e.orgUnit === clusterId
    )
    if (!schoolEvents.length) return null
 
    const latest = [...schoolEvents].sort(
      (a, b) => new Date(b.occurredAt) - new Date(a.occurredAt)
    )[0]
 
    const perfValue =
      latest.dataValues?.find(
        (v) => v.dataElement === PERFORMANCE_ELEMENT_UID
      )?.value || "No data"
 
    return {
      date: latest.occurredAt,
      performance: perfValue,
      dataValues: latest.dataValues || [], // ✅ include all data elements
    }
  }
 
 
 
  const clusterObj = clusters.find((c) => c.id === selectedCluster)
  const filteredSchools = clusterObj?.schools || []
 
  const schoolsWithVisits = filteredSchools.map((s) => {
    const inspection = getLastInspection(s.id, clusterObj?.id)
 
 
    return {
      id: s.id,
      name: s.name,
      district: clusterObj?.parentDistrict || "—",
      region: clusterObj?.parentRegion || "—",
      cluster: clusterObj?.name || "",
      lastVisit: inspection?.date
        ? inspection.date.split("T")[0]
        : "Never",
      performance: inspection?.performance || "N/A",
      createdDate: s.openingDate
        ? s.openingDate.split("T")[0]
        : "N/A",
      lastEvent: inspection?.dataValues || [], // ✅ pass to details
    }
  })

  return (
    <LoadingErrorWrapper 
      loading={loading} 
      error={error}
      loadingMessage="Loading Region 1 data..."
      errorTitle="Error loading data"
    >
      <Box className="content-panel">
        <Card>
          <Box padding="16px">
          <h2 style={{ margin: "12px", textAlign: "center" }}>
            School Visit Planner
          </h2>
 
          {/* Cluster Selector */}
          <Box
            className="cluster-container"
            display="flex"
            justifyContent="center"
          >
            <SingleSelectField
              label="Select Cluster from Region 1"
              inputWidth="320px"
              dense
              selected={selectedCluster}
              onChange={({ selected }) => {
                setSelectedCluster(selected)
                setSelectedSchool(null)
              }}
            >
              {clusters.map((c) => (
                <SingleSelectOption
                  key={c.id}
                  value={c.id}
                  label={c.name}
                />
              ))}
            </SingleSelectField>
          </Box>
 
          <Divider margin="16px 0" />
 
          {/* Table + Details */}
          {!selectedCluster ? (
            <NoticeBox>Please select a cluster to view schools.</NoticeBox>
          ) : (
            <Box
              display="flex"
              gap="16px"
              alignItems="flex-start"
              className="planner-content"
            >
              <ClusterTable
                filteredSchools={schoolsWithVisits}
                selectedSchool={selectedSchool}
                setSelectedSchool={setSelectedSchool}
              />
 
              {selectedSchool && (
                <SchoolDetails
                  selectedSchool={selectedSchool}
                  setSelectedSchool={setSelectedSchool}
                  scheduleVisit={scheduleVisit}            
                  scheduling={scheduling}
                  scheduleError={scheduleError}
                />
              )}
            </Box>
          )}
        </Box>
      </Card>
    </Box>
    </LoadingErrorWrapper>
  )
}
 