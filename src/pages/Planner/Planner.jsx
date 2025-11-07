import React, { useState, useEffect } from "react"
import {
  Box,
  Card,
  NoticeBox,
  SingleSelectField,
  SingleSelectOption,
  Divider,
  InputField,
} from "@dhis2/ui"
import { useDataQuery, useDataMutation } from "@dhis2/app-runtime"
import { ClusterTable } from "../../components/school/ClusterTable"
import { SchoolDetails } from "../../components/school/SchoolDetails"
import { LoadingErrorWrapper } from "../../components/common/LoadingErrorWrapper"
import { plannerQuery, scheduleVisitMutation, INSPECTION_PROGRAM_UID, INSPECTION_STAGE_UID, PERFORMANCE_ELEMENT_UID, REGION1_UID } from "../../api/queries"
import "./Planner.css"

export function Planner() {
  const { loading, error, data, refetch } = useDataQuery(plannerQuery)
 
    // === Mutation hook for scheduling visits ===
  const [scheduleVisit, { loading: scheduling, error: scheduleError }] =
  useDataMutation(scheduleVisitMutation)
 
  const [clusters, setClusters] = useState([])
  const [selectedCluster, setSelectedCluster] = useState("")
  const [selectedSchool, setSelectedSchool] = useState(null)
  const [searchQuery, setSearchQuery] = useState("")
 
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
      setSelectedCluster("all") // Default to showing all clusters
    }
  }, [data])

  // === Get list of org units enrolled in the program ===
  const enrolledOrgUnits = data?.programOrgUnits?.organisationUnits?.map(ou => ou.id) || []
  console.log('Enrolled org units in program:', enrolledOrgUnits)

  // === Extract events array safely ===
  const events = Array.isArray(data?.events?.events)
  ? data.events.events
  : Array.isArray(data?.events?.instances)
  ? data.events.instances
  : Array.isArray(data?.events)
  ? data.events
  : []

  // === Extract scheduled events array safely ===
  const scheduledEvents = Array.isArray(data?.scheduledEvents?.events)
  ? data.scheduledEvents.events
  : Array.isArray(data?.scheduledEvents?.instances)
  ? data.scheduledEvents.instances
  : Array.isArray(data?.scheduledEvents)
  ? data.scheduledEvents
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
 
 
 
  // === Filter schools based on selected cluster ===
  // If "all" is selected, combine schools from all clusters
  // Also filter to only show schools enrolled in the program
  // And filter by search query
  const filteredSchools = selectedCluster === "all"
    ? clusters.flatMap((c) => c.schools.map((s) => ({ ...s, clusterName: c.name, clusterId: c.id, parentDistrict: c.parentDistrict, parentRegion: c.parentRegion })))
        .filter(s => enrolledOrgUnits.includes(s.id))
        .filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : (clusters.find((c) => c.id === selectedCluster)?.schools || [])
        .filter(s => enrolledOrgUnits.includes(s.id))
        .filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase()))

  const schoolsWithVisits = filteredSchools.map((s) => {
    const clusterObj = selectedCluster === "all" 
      ? { id: s.clusterId, name: s.clusterName, parentDistrict: s.parentDistrict, parentRegion: s.parentRegion }
      : clusters.find((c) => c.id === selectedCluster)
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
          <Box className="box-padding-16">
          <h2 className="planner-page-title">
            School Visit Planner
          </h2>
 
          {/* Toolbar: Search (left) + Cluster dropdown (right) */}
          <div className="planner-toolbar">
            <div className="search-field">
              <InputField
                label="Search Schools"
                placeholder="Type school name to search..."
                dense
                value={searchQuery}
                onChange={({ value }) => setSearchQuery(value)}
                clearable
              />
            </div>
            <div className="cluster-field">
              <SingleSelectField
                label="Select Cluster from Region 1"
                dense
                selected={selectedCluster}
                onChange={({ selected }) => {
                  setSelectedCluster(selected)
                  setSelectedSchool(null)
                }}
              >
                <SingleSelectOption
                  key="all"
                  value="all"
                  label="All Clusters"
                />
                {clusters.map((c) => (
                  <SingleSelectOption
                    key={c.id}
                    value={c.id}
                    label={c.name}
                  />
                ))}
              </SingleSelectField>
            </div>
          </div>
 
          <Divider className="divider-margin" />
 
          {/* Table + Details */}
          {!selectedCluster ? (
            <NoticeBox>Please select a cluster to view schools.</NoticeBox>
          ) : (
            <Box className="planner-content">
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
                  refetch={refetch}
                  scheduledEvents={scheduledEvents}
                  key={`${selectedSchool.id}-${scheduledEvents.length}`}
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
 