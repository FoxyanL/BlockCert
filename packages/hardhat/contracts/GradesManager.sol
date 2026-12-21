// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.19;

/// @title GradesManager - simple student grade management
/// @notice The account that deploys the contract becomes the teacher.
contract GradesManager {
    address public teacher;
    mapping(address => uint8) private grades;

    event GradeSet(address indexed by, address indexed student, uint8 grade);

    modifier onlyTeacher() {
        require(msg.sender == teacher, "Only teacher");
        _;
    }

    constructor() {
        teacher = msg.sender;
    }

    /// @notice Read the grade assigned to the connected account.
    function getMyGrade() external view returns (uint8) {
        return grades[msg.sender];
    }

    /// @notice Read the grade assigned to any student address.
    function getGrade(address student) external view returns (uint8) {
        return grades[student];
    }

    /// @notice Set or update a student's grade. Only the teacher can call this.
    function setGrade(address student, uint8 grade) external onlyTeacher {
        require(student != address(0), "Bad student");
        require(grade <= 100, "Grade out of range");
        grades[student] = grade;
        emit GradeSet(msg.sender, student, grade);
    }
}
