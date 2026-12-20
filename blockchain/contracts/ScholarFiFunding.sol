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
/// @dev Deploy on Celo Sepolia with the ProjectPitch address as the constructor
///      argument. A zero address makes the deployer the fallback withdrawer.
contract ScholarFiFunding {
    address public immutable owner;
    IPitch public immutable pitch;

    mapping(uint256 => uint256) public totalFunding;
    mapping(uint256 => mapping(address => uint256)) public contributions;

    event ProjectFunded(uint256 indexed projectId, address indexed funder, uint256 amount);
    event FundsWithdrawn(uint256 indexed projectId, address indexed recipient, uint256 amount);

    modifier onlyOwner() {
        require(msg.sender == owner, "ScholarFiFunding: owner only");
        _;
    }

    constructor(address _pitchAddress) {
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

    /// @notice CELO pledged by one address to one project, in wei.
    function getContribution(uint256 _projectId, address _funder) external view returns (uint256) {
        return contributions[_projectId][_funder];
    }

    /// @notice Withdraw pledged CELO. Only the pitch project's owner may do this.
    /// @dev If the pitch lookup fails, the deployer may withdraw instead.
    function withdraw(uint256 _projectId, address payable _recipient, uint256 _amount) external {
        require(_recipient != address(0), "ScholarFiFunding: invalid recipient");
        require(_amount > 0 && _amount <= totalFunding[_projectId], "ScholarFiFunding: invalid amount");
        require(msg.sender == _projectOwner(_projectId), "ScholarFiFunding: not project owner");

        // Effects first: accounting and the event are finalized before any
        // external call so a reentrant caller sees the updated state.
        totalFunding[_projectId] -= _amount;
        emit FundsWithdrawn(_projectId, _recipient, _amount);

        // Interaction last.
        (bool sent, ) = _recipient.call{value: _amount}("");
        require(sent, "ScholarFiFunding: transfer failed");
    }

    /// @notice Emergency withdrawal for the deployer when no pitch contract is configured.
    function ownerWithdraw(address payable _recipient, uint256 _amount) external onlyOwner {
        require(_recipient != address(0), "ScholarFiFunding: invalid recipient");
        require(_amount > 0 && _amount <= address(this).balance, "ScholarFiFunding: invalid amount");
        (bool sent, ) = _recipient.call{value: _amount}("");
        require(sent, "ScholarFiFunding: transfer failed");
    }

    /// @dev Reject plain transfers so CELO is always associated with a project id.
    receive() external payable {
        revert("ScholarFiFunding: use fundProject(projectId)");
    }

    function _projectOwner(uint256 _projectId) internal view returns (address) {
        if (address(pitch) == address(0)) return owner;
        try pitch.getProject(_projectId) returns (IPitch.Project memory project) {
            if (project.owner != address(0)) return project.owner;
        } catch {
            // Fall back to the deployer if the pitch contract cannot be queried.
        }
        return owner;
    }
}
