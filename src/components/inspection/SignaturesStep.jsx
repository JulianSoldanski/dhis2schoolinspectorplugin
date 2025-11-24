import {
    ReactFinalForm,
    InputFieldFF,
    hasValue,
    Button,
    ButtonStrip,
    Box,
    NoticeBox,
    IconArrowLeft24,
    IconCheckmark24,
    IconSync24,
} from '@dhis2/ui'
import PropTypes from 'prop-types'
import React from 'react'
import ActionPointsList from '../actionPoints/ActionPointsList.jsx'
import InspectionSummary from './InspectionSummary.jsx'

export function SignaturesStep({
    submitted,
    submitting,
    values,
    grades,
    gradeOptions,
    courseOptions,
    actionPoints,
    actionPointStatusLabels,
    onBack,
    onSubmit,
    onReset,
}) {
    if (submitted) {
        // Success view
        return (
            <Box className="box-padding-16">
                <h3 className="submitted-heading">Saved Successfully!</h3>

                <Box className="submitted-summary box-margin-top-16">
                    <p>
                        <b>School:</b> {values.schoolName}
                    </p>
                    <p>
                        <b>Date:</b> {values.visitDate || '-'}
                    </p>
                    <p>
                        <b>Inspector:</b> {values.inspectorName}
                    </p>
                </Box>
                <Box className="box-margin-top-16">
                    <Button primary icon={<IconSync24 />} onClick={onReset}>
                        Start new inspection
                    </Button>
                </Box>
            </Box>
        )
    }

    return (
        <Box className="box-padding-16">
            <h3 className="review-heading">Final Confirmation</h3>

            {/* Full Summary Section */}
            <Box
                style={{
                    marginBottom: '40px',
                    padding: '16px',
                    backgroundColor: '#f9fafb',
                    borderRadius: '8px',
                }}
            >
                <InspectionSummary
                    schoolName={values.schoolName}
                    inspectorName={values.inspectorName}
                    visitDate={values.visitDate}
                    numberOfClassrooms={values.numberOfClassrooms}
                    numberOfMaleStudents={values.numberOfMaleStudents}
                    numberOfFemaleStudents={values.numberOfFemaleStudents}
                    numberOfMaleTeachers={values.numberOfMaleTeachers}
                    numberOfFemaleTeachers={values.numberOfFemaleTeachers}
                    grades={grades}
                    gradeOptions={gradeOptions}
                    courseOptions={courseOptions}
                />
            </Box>

            {/* Action Points Summary (Read-only) */}
            <Box
                style={{
                    marginTop: '32px',
                    marginBottom: '32px',
                    padding: '16px',
                    backgroundColor: '#f9fafb',
                    borderRadius: '8px',
                }}
            >
                {actionPoints.length === 0 ? (
                    <p
                        style={{
                            color: '#666',
                            margin: 0,
                        }}
                    >
                        No action points added.
                    </p>
                ) : (
                    <ActionPointsList
                        actionPoints={actionPoints}
                        actionPointStatusLabels={actionPointStatusLabels}
                        showDivider={false}
                        title="Confirmed Action Points"
                    />
                )}
            </Box>

            {/* Signature Fields */}
            <Box
                style={{
                    marginBottom: '40px',
                    padding: '16px',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                }}
            >
                <h4
                    style={{
                        marginTop: '32px',
                        marginBottom: '0px',
                    }}
                >
                    Signatures
                </h4>
                <div
                    style={{
                        display: 'flex',
                        gap: '16px',
                    }}
                >
                    <div style={{ flex: 1 }}>
                        <ReactFinalForm.Field
                            className="datainput-field"
                            name="inspectorSignature"
                            label="Inspector Signature"
                            component={InputFieldFF}
                            placeholder="Enter inspector name"
                            validate={hasValue}
                        />
                    </div>
                    <div style={{ flex: 1 }}>
                        <ReactFinalForm.Field
                            className="datainput-field"
                            name="facilityRepresentativeSignature"
                            label="Facility Representative Signature"
                            component={InputFieldFF}
                            placeholder="Enter facility representative name"
                            validate={hasValue}
                        />
                    </div>
                </div>
                <NoticeBox
                    info
                    style={{
                        marginTop: '12px',
                    }}
                >
                    Both signatures are required to save the inspection.
                </NoticeBox>
            </Box>

            {/* Submit Button */}
            <Box className="box-margin-top-16">
                <ButtonStrip>
                    <Button icon={<IconArrowLeft24 />} onClick={onBack}>
                        Back
                    </Button>
                    <Button
                        primary
                        icon={<IconCheckmark24 />}
                        onClick={onSubmit}
                        disabled={submitting}
                    >
                        {submitting ? 'Saving…' : 'Save Inspection'}
                    </Button>
                </ButtonStrip>
            </Box>
        </Box>
    )
}

SignaturesStep.propTypes = {
    actionPointStatusLabels: PropTypes.object.isRequired,
    actionPoints: PropTypes.array.isRequired,
    courseOptions: PropTypes.array.isRequired,
    gradeOptions: PropTypes.array.isRequired,
    grades: PropTypes.array.isRequired,
    submitted: PropTypes.bool.isRequired,
    submitting: PropTypes.bool.isRequired,
    values: PropTypes.object.isRequired,
    onBack: PropTypes.func.isRequired,
    onReset: PropTypes.func.isRequired,
    onSubmit: PropTypes.func.isRequired,
}
