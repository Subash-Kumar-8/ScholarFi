// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title ScholarFiPitch
/// @notice Stores the on-chain pitch record. Rich metadata (goal, category,
///         milestones) lives off-chain in the ScholarFi API.
contract ScholarFiPitch {
    struct Project {
        uint256 id;
        string name;
        string description;
        string githubLink;
        address owner;
        uint256 timestamp;
    }

    Project[] public projects;

    event ProjectPitched(
        uint256 indexed id,
        string name,
        string description,
        string githubLink,
        address indexed owner,
        uint256 timestamp
    );

    function pitchProject(
        string calldata _name,
        string calldata _description,
        string calldata _githubLink
    ) external {
        require(bytes(_name).length > 0, "ScholarFiPitch: name required");
        require(bytes(_description).length > 0, "ScholarFiPitch: description required");

        uint256 id = projects.length + 1;
        projects.push(
            Project({
                id: id,
                name: _name,
                description: _description,
                githubLink: _githubLink,
                owner: msg.sender,
                timestamp: block.timestamp
            })
        );

        emit ProjectPitched(id, _name, _description, _githubLink, msg.sender, block.timestamp);
    }

    function getAllProjects() external view returns (Project[] memory) {
        return projects;
    }

    /// @dev Uses 1-based ids, matching the backend and the funding contract.
    function getProject(uint256 _id) external view returns (Project memory) {
        require(_id > 0 && _id <= projects.length, "ScholarFiPitch: project not found");
        return projects[_id - 1];
    }

    function projectCount() external view returns (uint256) {
        return projects.length;
    }
}
