// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Minimal view of the already-deployed ProjectPitch contract.
/// @dev The field order must match the deployed contract's getProject() tuple.
interface IPitch {
    struct Project {
        uint256 id;
        string name;
        string description;
        string githubLink;
        address owner;
        uint256 timestamp;
    }

    function getProject(uint256 _id) external view returns (Project memory);
}

/// @title ScholarFiFunding
/// @notice Holds CELO pledges keyed by the numeric project id used by the API.
/// @dev Deploy on Celo Sepolia with a non-zero ProjectPitch address as the
///      constructor argument. Only the owner reported by that pitch contract
///      for a project may withdraw that project's funds; the deployer has no
///      privileged withdrawal role.
contract ScholarFiFunding {
    /// @notice Address that deployed this contract. Kept for read compatibility
    ///         only; it has no special permissions.
    address public immutable owner;
    IPitch public immutable pitch;

    /// @notice Remaining withdrawable CELO for a project, in wei.
    ///         Decreased when the project owner withdraws.
    mapping(uint256 => uint256) public totalFunding;

    /// @notice Lifetime CELO pledged by `_funder` to `_projectId`, in wei.
    ///         Accumulates on every fundProject() call and is never decreased
    ///         by withdrawals; it is a contribution history, not a withdrawable
    ///         balance. Use totalFunding / getProjectFunding for available funds.
    mapping(uint256 => mapping(address => uint256)) public contributions;

    event ProjectFunded(uint256 indexed projectId, address indexed funder, uint256 amount);
    event FundsWithdrawn(uint256 indexed projectId, address indexed recipient, uint256 amount);

    constructor(address _pitchAddress) {
        require(_pitchAddress != address(0), "ScholarFiFunding: pitch address required");
        owner = msg.sender;
        pitch = IPitch(_pitchAddress);
    }

    /// @notice Pledge CELO to a project. Called by the frontend after the API record is created.
    function fundProject(uint256 _projectId) external payable {
        require(msg.value > 0, "ScholarFiFunding: amount must be greater than zero");
        totalFunding[_projectId] += msg.value;
        contributions[_projectId][msg.sender] += msg.value;
        emit ProjectFunded(_projectId, msg.sender, msg.value);
    }

    /// @notice Total CELO pledged to a project, in wei.
    function getProjectFunding(uint256 _projectId) external view returns (uint256) {
        return totalFunding[_projectId];
    }

    /// @notice Lifetime CELO pledged by one address to one project, in wei.
    ///         Does not decrease when the project owner withdraws.
    function getContribution(uint256 _projectId, address _funder) external view returns (uint256) {
        return contributions[_projectId][_funder];
    }

    /// @notice Withdraw pledged CELO. Only the owner of the corresponding
    ///         pitch project may withdraw that project's available funding.
    /// @dev Reverts if the pitch contract cannot be queried or the project does
    ///      not exist. Uses checks-effects-interactions ordering; a failed
    ///      transfer reverts the entire transaction, restoring totalFunding.
    function withdraw(uint256 _projectId, address payable _recipient, uint256 _amount) external {
        require(_recipient != address(0), "ScholarFiFunding: invalid recipient");
        require(_amount > 0 && _amount <= totalFunding[_projectId], "ScholarFiFunding: invalid amount");
        require(msg.sender == _projectOwner(_projectId), "ScholarFiFunding: not project owner");

        // Effects first: accounting and the event are finalized before any
        // external call so a reentrant caller sees the updated state.
        totalFunding[_projectId] -= _amount;
        emit FundsWithdrawn(_projectId, _recipient, _amount);

        // Interaction last. A failed transfer reverts the state changes above.
        (bool sent, ) = _recipient.call{value: _amount}("");
        require(sent, "ScholarFiFunding: transfer failed");
    }

    /// @dev Reject plain transfers so CELO is always associated with a project id.
    receive() external payable {
        revert("ScholarFiFunding: use fundProject(projectId)");
    }

    /// @dev Resolves the project owner from the configured pitch contract.
    ///      Any lookup failure or missing project reverts; there is no deployer
    ///      fallback.
    function _projectOwner(uint256 _projectId) internal view returns (address projectOwner) {
        require(address(pitch).code.length > 0, "ScholarFiFunding: unable to query pitch contract");
        try pitch.getProject(_projectId) returns (IPitch.Project memory project) {
            projectOwner = project.owner;
        } catch {
            revert("ScholarFiFunding: unable to query pitch contract");
        }
        require(projectOwner != address(0), "ScholarFiFunding: project does not exist");
    }
}
