import {
    ReactFinalForm,
    InputFieldFF,
    TextAreaFieldFF,
    hasValue,
    number,
    composeValidators,
    Button,
    ButtonStrip,
    InputField,
    SingleSelectField,
    SingleSelectOption,
    Chip,
    Box,
    DataTable,
    DataTableHead,
    DataTableBody,
    DataTableRow,
    DataTableCell,
    IconAdd24,
    IconArrowRight24,
    IconArrowLeft24,
    IconDelete24,
} from '@dhis2/ui'
import PropTypes from 'prop-types'
import React from 'react'
import ActionPointsEditor from '../actionPoints/ActionPointsEditor.jsx'

export function InspectionDetailsStep({
    values,
    organisationUnit,
    grades,
    gradeOptions,
    courseOptions,
    actionPointStatusOptions,
    totalLearners,
    totalTeachers,
    totalTextbooksAllGrades,
    onBack,
    onContinue,
    gradeTotal,
    addGrade,
    setGradeOption,
    addSubject,
    setSubjectCourseOption,
    updateSubject,
    removeSubject,
    removeGrade,
}) {
    return (
        <Box className="box-padding-16">
            <Box className="box-flex-row">
                <Chip>{values.schoolName || 'No school selected'}</Chip>
            </Box>

            {/* Top meta */}
            <ReactFinalForm.Field
                className="datainput-field"
                name="inspectorName"
                label="Inspector Name"
                component={InputFieldFF}
                disabled
                validate={hasValue}
            />
            <ReactFinalForm.Field
                className="datainput-field"
                name="visitDate"
                label="Visit Date"
                component={InputFieldFF}
                type="date"
                validate={hasValue}
            />

            {/* Student Enrollment */}
            <h4 className="sub-header">Student Enrollment</h4>
            <p className="muted-help">
                Current number of learners at the school
            </p>
            <div className="grid-2">
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="numberOfMaleStudents"
                    label="Male Students"
                    component={InputFieldFF}
                    type="number"
                    min="0"
                    validate={composeValidators(hasValue, number)}
                />
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="numberOfFemaleStudents"
                    label="Female Students"
                    component={InputFieldFF}
                    type="number"
                    min="0"
                    validate={composeValidators(hasValue, number)}
                />
            </div>
            <div className="total-banner banner-row">
                <span>Total Number of Learners:</span>
                <span className="banner-count-right">{totalLearners}</span>
            </div>

            {/* Teaching Staff */}
            <h4 className="sub-header">Teaching Staff</h4>
            <p className="muted-help">
                Number of active teachers at the school
            </p>
            <div className="grid-2">
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="numberOfMaleTeachers"
                    label="Male Teachers"
                    component={InputFieldFF}
                    type="number"
                    min="0"
                    validate={composeValidators(hasValue, number)}
                />
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="numberOfFemaleTeachers"
                    label="Female Teachers"
                    component={InputFieldFF}
                    type="number"
                    min="0"
                    validate={composeValidators(hasValue, number)}
                />
            </div>
            <div className="total-banner banner-row">
                <span>Total Number of Teachers:</span>
                <span className="banner-count-right">{totalTeachers}</span>
            </div>

            {/* School Resources */}
            <h4 className="sub-header">School Resources</h4>
            <p className="muted-help">Current physical resources available</p>
            <div className="grid-2">
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="numberOfClassrooms"
                    label="Number of Classrooms"
                    component={InputFieldFF}
                    type="number"
                    min="0"
                    validate={composeValidators(hasValue, number)}
                />
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="numberOfChairs"
                    label="Number of Chairs"
                    component={InputFieldFF}
                    type="number"
                    min="0"
                    validate={composeValidators(hasValue, number)}
                />
            </div>
            <div className="grid-2">
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="numberOfTables"
                    label="Number of Tables"
                    component={InputFieldFF}
                    type="number"
                    min="0"
                    validate={composeValidators(hasValue, number)}
                />
            </div>
            <div className="grid-3">
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="toiletsMale"
                    label="Toilets (Male)"
                    component={InputFieldFF}
                    type="number"
                    min="0"
                    validate={composeValidators(hasValue, number)}
                />
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="toiletsFemale"
                    label="Toilets (Female)"
                    component={InputFieldFF}
                    type="number"
                    min="0"
                    validate={composeValidators(hasValue, number)}
                />
                <ReactFinalForm.Field
                    className="datainput-field"
                    name="toiletsUnisex"
                    label="Toilets (Unisex)"
                    component={InputFieldFF}
                    type="number"
                    min="0"
                    validate={composeValidators(hasValue, number)}
                />
            </div>

            {/* === Textbooks by School Level & Course === */}
            <h4 className="sub-header">Textbooks by School Level & Course</h4>
            <p className="muted-help">
                Select a school level and course from the defined option sets,
                then enter the number of textbooks
            </p>

            <>
                {grades.map((g, gi) => {
                    return (
                        <div key={g.id} className="grade-card">
                            {/* School Level select */}
                            <SingleSelectField
                                label="School Level"
                                selected={g.levelOptionId}
                                onChange={({ selected }) => {
                                    const meta = gradeOptions.find(
                                        (opt) => opt.id === selected
                                    )
                                    setGradeOption(gi, selected, meta)
                                }}
                                placeholder={
                                    gradeOptions.length > 0
                                        ? 'Choose school level...'
                                        : 'No options available'
                                }
                                disabled={gradeOptions.length === 0}
                            >
                                {gradeOptions.map((opt) => (
                                    <SingleSelectOption
                                        key={opt.id}
                                        value={opt.id}
                                        label={
                                            opt.displayName ||
                                            opt.name ||
                                            opt.code ||
                                            opt.id
                                        }
                                    />
                                ))}
                            </SingleSelectField>

                            {/* Courses Table */}
                            <div className="subjects-box">
                                <DataTable>
                                    <DataTableHead>
                                        <DataTableRow>
                                            <DataTableCell>
                                                Course
                                            </DataTableCell>
                                            <DataTableCell>
                                                Textbooks
                                            </DataTableCell>
                                            <DataTableCell>
                                                Actions
                                            </DataTableCell>
                                        </DataTableRow>
                                    </DataTableHead>
                                    <DataTableBody>
                                        {(g.subjects || []).map((s, si) => (
                                            <DataTableRow key={s.id}>
                                                <DataTableCell>
                                                    {/* Course select */}
                                                    <SingleSelectField
                                                        label="Course"
                                                        selected={
                                                            s.courseOptionId
                                                        }
                                                        onChange={({
                                                            selected,
                                                        }) => {
                                                            const meta =
                                                                courseOptions.find(
                                                                    (opt) =>
                                                                        opt.id ===
                                                                        selected
                                                                )
                                                            setSubjectCourseOption(
                                                                {
                                                                    gradeIndex:
                                                                        gi,
                                                                    subjectIndex:
                                                                        si,
                                                                    optionId:
                                                                        selected,
                                                                    optionMeta:
                                                                        meta,
                                                                }
                                                            )
                                                        }}
                                                        placeholder={
                                                            courseOptions.length >
                                                            0
                                                                ? 'Choose course...'
                                                                : 'No options available'
                                                        }
                                                        disabled={
                                                            courseOptions.length ===
                                                            0
                                                        }
                                                    >
                                                        {courseOptions.map(
                                                            (opt) => (
                                                                <SingleSelectOption
                                                                    key={opt.id}
                                                                    value={
                                                                        opt.id
                                                                    }
                                                                    label={
                                                                        opt.displayName ||
                                                                        opt.name ||
                                                                        opt.code ||
                                                                        opt.id
                                                                    }
                                                                />
                                                            )
                                                        )}
                                                    </SingleSelectField>
                                                </DataTableCell>
                                                <DataTableCell>
                                                    {/* Textbooks count input */}
                                                    <InputField
                                                        label="Textbooks"
                                                        type="number"
                                                        min="0"
                                                        value={s.textbooks}
                                                        onChange={({ value }) =>
                                                            updateSubject({
                                                                gradeIndex: gi,
                                                                subjectIndex:
                                                                    si,
                                                                field: 'textbooks',
                                                                value,
                                                            })
                                                        }
                                                    />
                                                </DataTableCell>
                                                <DataTableCell>
                                                    <Button
                                                        small
                                                        secondary
                                                        icon={<IconDelete24 />}
                                                        onClick={() =>
                                                            removeSubject(
                                                                gi,
                                                                si
                                                            )
                                                        }
                                                    >
                                                        Delete
                                                    </Button>
                                                </DataTableCell>
                                            </DataTableRow>
                                        ))}
                                    </DataTableBody>
                                </DataTable>
                                <div className="subjects-footer-row">
                                    <Button
                                        small
                                        icon={<IconAdd24 />}
                                        onClick={() => addSubject(gi)}
                                    >
                                        Add Course
                                    </Button>
                                </div>
                            </div>

                            {/* Display total for this level */}
                            <div className="grade-total">
                                {g.levelLabel?.trim() ||
                                    gradeOptions.find(
                                        (opt) => opt.id === g.levelOptionId
                                    )?.displayName ||
                                    'Level'}{' '}
                                Total: {gradeTotal(g)} textbooks
                            </div>
                            {/* Delete Grade button */}
                            <div className="grade-footer-row">
                                <Button
                                    small
                                    secondary
                                    icon={<IconDelete24 />}
                                    onClick={() => removeGrade(gi)}
                                >
                                    Remove Grade
                                </Button>
                            </div>
                        </div>
                    )
                })}
                <div className="textbooks-footer-row">
                    <Button small icon={<IconAdd24 />} onClick={addGrade}>
                        Add School Level
                    </Button>
                </div>
            </>
            <div className="total-banner banner-row">
                <span>Total Textbooks Across All Levels:</span>
                <span className="banner-count-right">
                    {totalTextbooksAllGrades} textbooks
                </span>
            </div>

            {/* Action Points */}
            <h4 className="sub-header">Action Points</h4>
            <p className="muted-help">
                Capture follow-up actions agreed with the school. Only action
                points marked as confirmed will be saved.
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
                            comment: '',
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

            <ReactFinalForm.Field
                className="datainput-field"
                name="comments"
                label="Comments"
                component={TextAreaFieldFF}
                rows={4}
            />

            <div className="actions-row">
                <ButtonStrip>
                    <Button icon={<IconArrowLeft24 />} onClick={onBack}>
                        Back
                    </Button>
                    <Button
                        primary
                        icon={<IconArrowRight24 />}
                        onClick={onContinue}
                        disabled={!organisationUnit}
                    >
                        Continue to Review
                    </Button>
                </ButtonStrip>
            </div>
        </Box>
    )
}

InspectionDetailsStep.propTypes = {
    actionPointStatusOptions: PropTypes.array.isRequired,
    addGrade: PropTypes.func.isRequired,
    addSubject: PropTypes.func.isRequired,
    courseOptions: PropTypes.array.isRequired,
    gradeOptions: PropTypes.array.isRequired,
    gradeTotal: PropTypes.func.isRequired,
    grades: PropTypes.array.isRequired,
    removeGrade: PropTypes.func.isRequired,
    removeSubject: PropTypes.func.isRequired,
    setGradeOption: PropTypes.func.isRequired,
    setSubjectCourseOption: PropTypes.func.isRequired,
    totalLearners: PropTypes.number.isRequired,
    totalTeachers: PropTypes.number.isRequired,
    totalTextbooksAllGrades: PropTypes.number.isRequired,
    updateSubject: PropTypes.func.isRequired,
    values: PropTypes.object.isRequired,
    onBack: PropTypes.func.isRequired,
    onContinue: PropTypes.func.isRequired,
    organisationUnit: PropTypes.object,
}
