import {
    ReactFinalForm,
    Button,
    ButtonStrip,
    Box,
    Card,
    IconArrowRight24,
    IconArrowLeft24,
} from '@dhis2/ui'
import PropTypes from 'prop-types'
import React from 'react'
import ActionPointsEditor from '../actionPoints/ActionPointsEditor.jsx'
import ClusterComparison from '../analytics/ClusterComparison.jsx'
import ExecutiveSummary from '../analytics/ExecutiveSummary.jsx'
import HistoricalTrends from '../analytics/HistoricalTrends.jsx'
import StandardsCompliance from '../analytics/StandardsCompliance.jsx'
import InspectionSummary from './InspectionSummary.jsx'

export function ReviewStep({
    organisationUnit,
    values,
    grades,
    gradeOptions,
    courseOptions,
    totalTextbooksAllGrades,
    convertFormValuesToInspectionData,
    analyticsTab,
    setAnalyticsTab,
    actionPointStatusOptions,
    onBack,
    onContinue,
}) {
    return (
        <Box className="box-padding-16">
            <h3 className="review-heading">Review inspection</h3>

            {/* Analytics Section */}
            {organisationUnit && (
                <Box className="analytics-section">
                    <hr className="analytics-divider" />
                    <h4 className="sub-header analytics-header">Analytics</h4>

                    {/* Tabs */}
                    <Box
                        className="tabs-container"
                        display="flex"
                        gap="0.5rem"
                        marginBottom="1rem"
                    >
                        {[
                            {
                                id: 'summary',
                                label: 'Executive Summary',
                            },
                            {
                                id: 'standards',
                                label: 'Standards Compliance',
                            },
                            {
                                id: 'trends',
                                label: 'Historical Trends',
                            },
                            {
                                id: 'comparison',
                                label: 'Cluster Comparison',
                            },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                className={`tab-btn ${
                                    analyticsTab === tab.id ? 'active' : ''
                                }`}
                                onClick={() => setAnalyticsTab(tab.id)}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </Box>

                    {/* Tab Content */}
                    <Box className="tab-content">
                        {analyticsTab === 'summary' && (
                            <ExecutiveSummary
                                school={organisationUnit}
                                inspectionData={convertFormValuesToInspectionData(
                                    values,
                                    totalTextbooksAllGrades
                                )}
                            />
                        )}
                        {analyticsTab === 'standards' && (
                            <Card className="analytics-card">
                                <StandardsCompliance
                                    school={organisationUnit}
                                    inspectionData={convertFormValuesToInspectionData(
                                        values,
                                        totalTextbooksAllGrades
                                    )}
                                />
                            </Card>
                        )}
                        {analyticsTab === 'trends' && (
                            <Card className="analytics-card">
                                <HistoricalTrends
                                    school={organisationUnit}
                                    inspectionData={convertFormValuesToInspectionData(
                                        values,
                                        totalTextbooksAllGrades
                                    )}
                                />
                            </Card>
                        )}
                        {analyticsTab === 'comparison' && (
                            <Card className="analytics-card">
                                <ClusterComparison
                                    school={organisationUnit}
                                    inspectionData={convertFormValuesToInspectionData(
                                        values,
                                        totalTextbooksAllGrades
                                    )}
                                />
                            </Card>
                        )}
                    </Box>
                </Box>
            )}
            <Box className="modal-summary">
                <InspectionSummary
                    schoolName={
                        organisationUnit?.displayName ||
                        organisationUnit?.name ||
                        ''
                    }
                    inspectorName={values.inspectorSignature || ''}
                    visitDate={values.date}
                    numberOfClassrooms={values.numberOfClassrooms}
                    numberOfMaleStudents={values.numberOfMaleStudents}
                    numberOfFemaleStudents={values.numberOfFemaleStudents}
                    numberOfMaleTeachers={values.numberOfMaleTeachers}
                    numberOfFemaleTeachers={values.numberOfFemaleTeachers}
                    grades={grades}
                    gradeOptions={gradeOptions}
                    courseOptions={courseOptions}
                    totalTextbooks={totalTextbooksAllGrades}
                />

                {/* Action Points Section */}
                <h4 className="sub-header action-points-header">
                    Action Points
                </h4>
                <p className="muted-help">
                    Capture follow-up actions agreed with the school. Only
                    action points marked as confirmed will be saved.
                </p>
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="actionPoints"
                >
                    {({ input: { value, onChange } }) => {
                        const currentActionPoints = Array.isArray(value)
                            ? value
                            : []

                        const handleAdd = () => {
                            // Get the first available option value as default
                            const defaultStatus =
                                actionPointStatusOptions.length > 0
                                    ? actionPointStatusOptions[0].value
                                    : 'PENDING'
                            const newActionPoint = {
                                id: Date.now() + Math.random(),
                                description: '',
                                dueDate: '',
                                status: defaultStatus,
                                confirmed: false,
                            }
                            onChange([...currentActionPoints, newActionPoint])
                        }

                        const handleUpdate = (index, field, newValue) => {
                            const updated = currentActionPoints.map((ap, i) =>
                                i === index ? { ...ap, [field]: newValue } : ap
                            )
                            onChange(updated)
                        }

                        const handleRemove = (index) => {
                            const updated = currentActionPoints.filter(
                                (_, i) => i !== index
                            )
                            onChange(updated)
                        }

                        return (
                            <ActionPointsEditor
                                actionPoints={currentActionPoints}
                                onAdd={handleAdd}
                                onUpdate={handleUpdate}
                                onRemove={handleRemove}
                                statusOptions={actionPointStatusOptions}
                            />
                        )
                    }}
                </ReactFinalForm.Field>
            </Box>

            <Box className="modal-summary">
                <ButtonStrip>
                    <Button icon={<IconArrowLeft24 />} onClick={onBack}>
                        Back
                    </Button>
                    <Button
                        primary
                        icon={<IconArrowRight24 />}
                        onClick={onContinue}
                    >
                        Continue to Signatures
                    </Button>
                </ButtonStrip>
            </Box>
        </Box>
    )
}

ReviewStep.propTypes = {
    actionPointStatusOptions: PropTypes.array.isRequired,
    analyticsTab: PropTypes.string.isRequired,
    convertFormValuesToInspectionData: PropTypes.func.isRequired,
    courseOptions: PropTypes.array.isRequired,
    gradeOptions: PropTypes.array.isRequired,
    grades: PropTypes.array.isRequired,
    setAnalyticsTab: PropTypes.func.isRequired,
    totalTextbooksAllGrades: PropTypes.number.isRequired,
    values: PropTypes.object.isRequired,
    onBack: PropTypes.func.isRequired,
    onContinue: PropTypes.func.isRequired,
    organisationUnit: PropTypes.object,
}
